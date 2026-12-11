import { likePattern, phoneKey } from '../../shared/text.js';
import { buildOrder, listPage, toRecord, toRecords } from './query.js';

const COLUMNS = `cu.id, cu.ref, cu.name, cu.phone, cu.phone_alt, cu.address, cu.email, cu.notes, cu.version,
  cu.archived_at, cu.created_at, cu.updated_at`;

/**
 * Totals per customer, from the one balance (F-08). Debts and credits of different bookings
 * are shown side by side and never netted. Each booking's figures are read once, then added.
 * `where` limits the bookings read, and with them the customers that get a row.
 */
const totalsOf = (where = '') => `LEFT JOIN (
    WITH booking AS MATERIALIZED (
      SELECT v.customer_id, b.status, b.event_date, v.outstanding_cents, o.out_qty
      FROM v_booking_balances AS v
      JOIN v_booking_operations AS o ON o.booking_id = v.booking_id
      JOIN bookings AS b ON b.id = v.booking_id ${where})
    SELECT customer_id,
           SUM(status <> 'draft') AS booking_count,
           SUM(MAX(outstanding_cents, 0)) AS owed_cents,
           SUM(MAX(-outstanding_cents, 0)) AS credit_cents,
           SUM(out_qty) AS out_qty,
           MAX(iif(status <> 'cancelled', event_date, NULL)) AS last_event_date
    FROM booking GROUP BY customer_id) AS t ON t.customer_id = cu.id`;
const TOTALS = totalsOf();
const TOTAL_COLUMNS = `IFNULL(t.booking_count, 0) AS booking_count, IFNULL(t.owed_cents, 0) AS owed_cents,
  IFNULL(t.credit_cents, 0) AS credit_cents, IFNULL(t.out_qty, 0) AS out_qty, t.last_event_date`;
const LISTED = 'SELECT value FROM json_each(:ids)';

const SORTS = {
  name: 'cu.name COLLATE NOCASE',
  bookings: 'booking_count',
  lastEvent: 't.last_event_date',
  owed: 'owed_cents',
};
/** These need the totals of every customer before a page can be chosen. */
const SORTS_BY_TOTALS = ['bookings', 'lastEvent', 'owed'];

const PHONE_TEXT = /^[\d\s+().-]+$/;

/**
 * Matches a name, reference or any part of a phone number, however it is written. Text with
 * letters is never a phone number: the digits of "BK-0155" would find unrelated customers.
 */
export function customerSearch(search) {
  const digits = PHONE_TEXT.test(search) ? phoneKey(search) : '';
  const byPhone = digits.length >= 3;
  return {
    sql: `cu.search_key LIKE :search ESCAPE '\\'${byPhone ? " OR cu.phone_key LIKE '%' || :digits || '%'" : ''}`,
    params: { search: likePattern(search), ...(byPhone ? { digits } : {}) },
  };
}

export function createCustomerRepository(context) {
  const conditionsOf = ({ search = '', status = 'active', owes = false, hasEquipment = false }) => {
    const match = customerSearch(search);
    return [
      [status === 'active', 'cu.archived_at IS NULL'],
      [status === 'archived', 'cu.archived_at IS NOT NULL'],
      [search !== '', match.sql, match.params],
      [owes, 't.owed_cents > 0'],
      [hasEquipment, 't.out_qty > 0'],
    ];
  };

  return {
    find: (id) => toRecord(context.sql(`SELECT ${COLUMNS} FROM customers AS cu WHERE cu.id = ?`).get(id)),

    findWithTotals: (id) => toRecord(context.sql(
      `SELECT ${COLUMNS}, ${TOTAL_COLUMNS} FROM customers AS cu ${totalsOf('WHERE v.customer_id = :id')} WHERE cu.id = :id`,
    ).get({ id })),

    list(filter) {
      const conditions = conditionsOf(filter);
      const order = buildOrder(SORTS, filter, 'cu.name COLLATE NOCASE, cu.id');
      if (filter.owes || filter.hasEquipment) {
        return listPage(context, { select: `${COLUMNS}, ${TOTAL_COLUMNS}`, from: `customers AS cu ${TOTALS}`, conditions, order, filter });
      }
      if (SORTS_BY_TOTALS.includes(filter.sort)) {
        // The totals choose the order, not which customers are listed: the LEFT JOIN gives each customer
        // one row, with or without totals. So only the page reads them, and the count reads customers alone.
        return listPage(context, {
          select: `${COLUMNS}, ${TOTAL_COLUMNS}`, from: `customers AS cu ${TOTALS}`, countFrom: 'customers AS cu', conditions, order, filter,
        });
      }
      // Neither the filter nor the order needs totals, so only the customers on the page get them.
      return context.read(() => {
        const page = listPage(context, { select: COLUMNS, from: 'customers AS cu', conditions, order, filter });
        const totals = new Map(toRecords(context.sql(
          `SELECT cu.id, ${TOTAL_COLUMNS} FROM customers AS cu ${totalsOf(`WHERE v.customer_id IN (${LISTED})`)}
           WHERE cu.id IN (${LISTED})`,
        ).all({ ids: JSON.stringify(page.rows.map((row) => row.id)) })).map(({ id, ...figures }) => [id, figures]));
        return { ...page, rows: page.rows.map((row) => ({ ...row, ...totals.get(row.id) })) };
      });
    },

    pick({ search = '', limit }) {
      const match = customerSearch(search);
      return toRecords(context.sql(
        `SELECT ${COLUMNS},
           (SELECT MAX(b.event_date) FROM bookings AS b
             WHERE b.customer_id = cu.id AND b.status <> 'cancelled') AS last_event_date
         FROM customers AS cu WHERE cu.archived_at IS NULL AND (${match.sql})
         ORDER BY cu.name COLLATE NOCASE, cu.id LIMIT :limit`,
      ).all({ ...match.params, limit }));
    },

    /** People who may be the same customer: one equal phone number, or an equal name. */
    similar: ({ phoneKeys, nameKey, exceptId }) => toRecords(context.sql(
      `SELECT ${COLUMNS} FROM customers AS cu
       WHERE cu.id <> :exceptId AND (
         (:nameKey <> '' AND cu.name_key = :nameKey)
         OR EXISTS (SELECT 1 FROM json_each(:phones) AS p WHERE ' ' || cu.phone_key || ' ' LIKE '% ' || p.value || ' %'))
       ORDER BY cu.archived_at IS NOT NULL, cu.id LIMIT 5`,
    ).all({ phones: JSON.stringify(phoneKeys), nameKey, exceptId })),

    insert: (customer) => Number(context.sql(
      `INSERT INTO customers (ref, name, phone, phone_alt, address, email, notes, search_key, name_key, phone_key,
         created_at, updated_at)
       VALUES (:ref, :name, :phone, :phoneAlt, :address, :email, :notes, :searchKey, :nameKey, :phoneKey, :now, :now)`,
    ).run(customer).lastInsertRowid),

    update: (customer) => context.sql(
      `UPDATE customers SET name = :name, phone = :phone, phone_alt = :phoneAlt, address = :address, email = :email,
         notes = :notes, search_key = :searchKey, name_key = :nameKey, phone_key = :phoneKey,
         version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run(customer).changes,

    setArchived: ({ id, archivedAt, now }) => context.sql(
      'UPDATE customers SET archived_at = ?, version = version + 1, updated_at = ? WHERE id = ?',
    ).run(archivedAt, now, id).changes,

    remove: (id) => context.sql('DELETE FROM customers WHERE id = ?').run(id).changes,

    /** Bookings that still need something: an event, equipment or money. */
    openBookings: (id) => context.sql(
      `SELECT COUNT(*) AS n FROM bookings AS b
       JOIN v_booking_balances AS v ON v.booking_id = b.id JOIN v_booking_operations AS o ON o.booking_id = b.id
       WHERE b.customer_id = ? AND (b.status IN ('draft', 'confirmed') OR v.outstanding_cents <> 0 OR o.out_qty > 0)`,
    ).get(id).n,

    hasBookings: (id) => context.sql(
      'SELECT EXISTS (SELECT 1 FROM bookings WHERE customer_id = ?) AS used',
    ).get(id).used === 1,
  };
}
