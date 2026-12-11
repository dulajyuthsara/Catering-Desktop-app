import { likePattern } from '../../shared/text.js';
import { customerSearch } from './customers.repo.js';
import { RECEIVED, REFUNDED } from './payments.repo.js';
import { buildWhere, toRecord, toRecords } from './query.js';

/**
 * Read-only queries for accounting, reports and the dashboard. Balances come from the one
 * balance view (F-08) and cash from the posted entries, by the day the money moved (F-09).
 */

const BOOKING_FROM = `bookings AS b
  JOIN customers AS cu ON cu.id = b.customer_id
  JOIN v_booking_operations AS o ON o.booking_id = b.id
  JOIN v_booking_balances AS v ON v.booking_id = b.id`;
const BOOKING_COLUMNS = `b.id AS booking_id, b.ref, b.event_name, b.event_date, b.required_time, b.venue, b.return_date, b.dispatch_date,
  cu.id AS customer_id, cu.name AS customer_name, cu.phone AS customer_phone,
  o.display_status, o.out_qty, v.payment_status, v.billable_cents, v.received_cents, v.outstanding_cents`;

/** F-10: estimated from the costs copied to the booking. A missing cost makes it incomplete, never free (PC-08). */
const FOOD_COST = `(SELECT SUM(m.servings * mi.portions * IFNULL(mi.unit_cost_cents, 0)) FROM booking_menus AS m
    JOIN booking_menu_items AS mi ON mi.booking_menu_id = m.id WHERE m.booking_id = b.id)`;
const MISSING_COSTS = `(SELECT COUNT(*) FROM booking_menus AS m JOIN booking_menu_items AS mi ON mi.booking_menu_id = m.id
    WHERE m.booking_id = b.id AND mi.unit_cost_cents IS NULL)`;

export function createReportRepository(context) {
  const all = (sql, params = {}) => toRecords(context.sql(sql).all(params));
  const one = (sql, params = {}) => toRecord(context.sql(sql).get(params));

  const inPeriod = (column, { from, to }) => [
    [Boolean(from), `${column} >= :from`, { from }],
    [Boolean(to), `${column} <= :to`, { to }],
  ];

  function entrySearch(search, columns) {
    if (!search) return [false];
    const match = customerSearch(search);
    return [true, `${columns.map((column) => `${column} LIKE :term ESCAPE '\\'`).join(' OR ')} OR ${match.sql}`,
      { term: likePattern(search), ...match.params }];
  }

  function paymentRows(conditions) {
    const { where, params } = buildWhere(conditions);
    return all(
      `SELECT p.id, p.ref, p.type, p.entry_date, p.method, p.reference, p.cheque_number, p.cheque_bank, p.reason, p.operator,
              p.amount_cents, p.signed_cents, original.ref AS reverses_ref,
              b.id AS booking_id, b.ref AS booking_ref, cu.id AS customer_id, cu.name AS customer_name
       FROM payments AS p JOIN bookings AS b ON b.id = p.booking_id JOIN customers AS cu ON cu.id = b.customer_id
       LEFT JOIN payments AS original ON original.id = p.reverses_id
       ${where} ORDER BY p.entry_date, p.id`, params,
    );
  }

  return {
    // --- Cash ----------------------------------------------------------------------

    /** Cash by month. A month without entries has no row. */
    cashByMonth: ({ from, to }) => all(
      `SELECT month, SUM(received) AS received_cents, SUM(refunded) AS refunded_cents, SUM(spent) AS expenses_cents FROM (
         SELECT substr(p.entry_date, 1, 7) AS month, ${RECEIVED} AS received, ${REFUNDED} AS refunded, 0 AS spent
           FROM payments AS p WHERE p.entry_date BETWEEN :from AND :to
         UNION ALL
         SELECT substr(entry_date, 1, 7), 0, 0, signed_cents FROM expenses WHERE entry_date BETWEEN :from AND :to)
       GROUP BY month ORDER BY month`, { from, to },
    ),

    incomeByMonthAndMethod: ({ from, to }) => all(
      `SELECT substr(p.entry_date, 1, 7) AS month, p.method, SUM(${RECEIVED}) AS received_cents, SUM(${REFUNDED}) AS refunded_cents
       FROM payments AS p WHERE p.entry_date BETWEEN :from AND :to GROUP BY month, p.method`, { from, to },
    ),

    byMethod: ({ from, to }) => all(
      `SELECT p.method, SUM(p.type = 'payment') AS payment_count, SUM(${RECEIVED}) AS received_cents, SUM(${REFUNDED}) AS refunded_cents
       FROM payments AS p WHERE p.entry_date BETWEEN :from AND :to GROUP BY p.method`, { from, to },
    ),

    /** Money received, with the entries that cancel it. Refunds are a different list. */
    incomeEntries: ({ search, method, customerId, ...period }) => paymentRows([
      [true, "p.type IN ('payment', 'payment_reversal')"],
      ...inPeriod('p.entry_date', period),
      [Boolean(method), 'p.method = :method', { method }],
      [Boolean(customerId), 'cu.id = :customerId', { customerId }],
      entrySearch(search, ['b.search_key', 'p.ref', 'p.reference', 'p.cheque_number']),
    ]),

    correctionEntries: ({ search, customerId, ...period }) => paymentRows([
      [true, "p.type <> 'payment'"],
      ...inPeriod('p.entry_date', period),
      [Boolean(customerId), 'cu.id = :customerId', { customerId }],
      entrySearch(search, ['b.search_key', 'p.ref', 'p.reference', 'p.cheque_number']),
    ]),

    expenseEntries({ search = '', categoryId, method, ...period }) {
      const { where, params } = buildWhere([
        ...inPeriod('e.entry_date', period),
        [Boolean(categoryId), 'e.category_id = :categoryId', { categoryId }],
        [Boolean(method), 'e.method = :method', { method }],
        [search !== '', `e.ref LIKE :term ESCAPE '\\' OR e.reference LIKE :term ESCAPE '\\' OR c.search_key LIKE :term ESCAPE '\\'
           OR replace(replace(e.description, char(8205), ''), char(8204), '') LIKE :term ESCAPE '\\'`, { term: likePattern(search) }],
      ]);
      return all(
        `SELECT e.id, e.ref, e.type, e.entry_date, e.description, e.method, e.reference, e.reason, e.signed_cents, e.operator,
                c.name AS category_name, original.ref AS reverses_ref, r.ref AS reversed_by_ref, e.replaces_id
         FROM expenses AS e JOIN expense_categories AS c ON c.id = e.category_id
         LEFT JOIN expenses AS original ON original.id = e.reverses_id LEFT JOIN expenses AS r ON r.reverses_id = e.id
         ${where} ORDER BY e.entry_date, e.id`, params,
      );
    },

    expensesByMonthAndCategory({ categoryId, ...period }) {
      const { where, params } = buildWhere([
        ...inPeriod('e.entry_date', period),
        [Boolean(categoryId), 'e.category_id = :categoryId', { categoryId }],
      ]);
      return all(
        `SELECT substr(e.entry_date, 1, 7) AS month, c.id AS category_id, c.name AS category_name,
                SUM(e.type = 'expense') - SUM(e.type = 'reversal') AS entry_count, SUM(e.signed_cents) AS amount_cents
         FROM expenses AS e JOIN expense_categories AS c ON c.id = e.category_id ${where}
         GROUP BY month, c.id ORDER BY month, amount_cents DESC, c.id`, params,
      );
    },

    /** Cash-method entries only. A transfer or a cheque never passes through the cash box. */
    cashEntries: ({ from, to }) => all(
      `SELECT entry_date, created_at, ref, kind, detail, reference_text, signed_cents FROM (
         SELECT p.entry_date, p.created_at, p.id, p.ref, p.type AS kind, cu.name AS detail, b.ref AS reference_text, p.signed_cents
           FROM payments AS p JOIN bookings AS b ON b.id = p.booking_id JOIN customers AS cu ON cu.id = b.customer_id
           WHERE p.method = 'cash' AND p.entry_date BETWEEN :from AND :to
         UNION ALL
         SELECT e.entry_date, e.created_at, e.id, e.ref, iif(e.type = 'expense', 'expense', 'expense_reversal'),
                c.name || ': ' || e.description, e.reference, -e.signed_cents
           FROM expenses AS e JOIN expense_categories AS c ON c.id = e.category_id
           WHERE e.method = 'cash' AND e.entry_date BETWEEN :from AND :to)
       ORDER BY entry_date, created_at, ref`, { from, to },
    ),

    cashBefore: ({ from }) => one(
      `SELECT (SELECT IFNULL(SUM(signed_cents), 0) FROM payments WHERE method = 'cash' AND entry_date < :from)
            - (SELECT IFNULL(SUM(signed_cents), 0) FROM expenses WHERE method = 'cash' AND entry_date < :from) AS balance_cents`, { from },
    ).balanceCents,

    // --- Not cash ------------------------------------------------------------------

    invoicedBetween: ({ from, to }) => one(
      `SELECT COUNT(*) AS count, IFNULL(SUM(i.total_cents), 0) AS total_cents FROM invoices AS i
       WHERE i.issue_date BETWEEN :from AND :to
         AND NOT EXISTS (SELECT 1 FROM invoice_adjustments AS a WHERE a.invoice_id = i.id AND a.type = 'void')`, { from, to },
    ),

    foodEstimates({ customerId, ...period }) {
      const { where, params } = buildWhere([
        [true, "b.status IN ('confirmed', 'completed')"],
        [true, 'EXISTS (SELECT 1 FROM booking_menus AS m WHERE m.booking_id = b.id)'],
        ...inPeriod('b.event_date', period),
        [Boolean(customerId), 'b.customer_id = :customerId', { customerId }],
      ]);
      return all(
        `SELECT b.id AS booking_id, b.ref, b.event_name, b.event_date, cu.name AS customer_name,
                (SELECT SUM(servings) FROM booking_menus WHERE booking_id = b.id) AS plates,
                b.catering_total_cents, IFNULL(${FOOD_COST}, 0) AS cost_cents, ${MISSING_COSTS} AS missing_costs
         FROM bookings AS b JOIN customers AS cu ON cu.id = b.customer_id ${where} ORDER BY b.event_date, b.id`, params,
      );
    },

    // --- Bookings and balances -----------------------------------------------------

    bookings({ customerId, bookingStatus, paymentStatus, ...period }) {
      const { where, params } = buildWhere([
        ...inPeriod('b.event_date', period),
        [Boolean(customerId), 'b.customer_id = :customerId', { customerId }],
        [Boolean(bookingStatus), 'o.display_status = :bookingStatus', { bookingStatus }],
        [Boolean(paymentStatus), 'v.payment_status = :paymentStatus', { paymentStatus }],
      ]);
      return all(
        `SELECT ${BOOKING_COLUMNS}, b.catering_total_cents, b.rental_total_cents,
                b.transport_charge_cents + b.extras_total_cents - b.discount_cents AS other_cents,
                v.billable_cents - b.contract_total_cents AS later_cents
         FROM ${BOOKING_FROM} ${where} ORDER BY b.event_date, b.id`, params,
      );
    },

    owing({ customerId, limit = -1, ...period } = {}) {
      const { where, params } = buildWhere([
        [true, 'v.outstanding_cents > 0'],
        ...inPeriod('b.event_date', period),
        [Boolean(customerId), 'b.customer_id = :customerId', { customerId }],
      ]);
      return all(`SELECT ${BOOKING_COLUMNS} FROM ${BOOKING_FROM} ${where} ORDER BY v.outstanding_cents DESC, b.id LIMIT :limit`, { ...params, limit });
    },

    /** Debts and credits are added up apart, because one booking never pays for another. */
    customerBalances({ customerId }) {
      const { where, params } = buildWhere([
        [true, "b.status <> 'draft'"],
        [Boolean(customerId), 'cu.id = :customerId', { customerId }],
      ]);
      return all(
        `SELECT cu.id AS customer_id, cu.ref, cu.name AS customer_name, cu.phone AS customer_phone, COUNT(*) AS booking_count,
                SUM(v.billable_cents) AS billable_cents, SUM(v.received_cents) AS received_cents,
                SUM(MAX(v.outstanding_cents, 0)) AS owed_cents, SUM(MAX(-v.outstanding_cents, 0)) AS credit_cents
         FROM ${BOOKING_FROM} ${where} GROUP BY cu.id ORDER BY owed_cents DESC, cu.name COLLATE NOCASE, cu.id`, params,
      );
    },

    receivables: () => one(
      `SELECT IFNULL(SUM(MAX(outstanding_cents, 0)), 0) AS owed_cents, IFNULL(SUM(outstanding_cents > 0), 0) AS owed_count,
              IFNULL(SUM(MAX(-outstanding_cents, 0)), 0) AS credit_cents FROM v_booking_balances`,
    ),

    paymentStatuses: () => all(
      `SELECT v.payment_status AS status, COUNT(*) AS count FROM v_booking_balances AS v JOIN bookings AS b ON b.id = v.booking_id
       WHERE b.status IN ('confirmed', 'completed') GROUP BY v.payment_status`,
    ),

    bookingsByMonth: ({ from, to }) => all(
      `SELECT substr(event_date, 1, 7) AS month, COUNT(*) AS count FROM bookings
       WHERE status IN ('confirmed', 'completed') AND event_date BETWEEN :from AND :to GROUP BY month`, { from, to },
    ),

    // --- Equipment -----------------------------------------------------------------

    equipmentRented({ categoryId, itemId, ...period }) {
      const { where, params } = buildWhere([
        [true, "b.status IN ('confirmed', 'completed') AND bi.quantity > 0"],
        ...inPeriod('b.event_date', period),
        [Boolean(categoryId), 'i.category_id = :categoryId', { categoryId }],
        [Boolean(itemId), 'i.id = :itemId', { itemId }],
      ]);
      return all(
        `SELECT i.id AS item_id, i.code, i.name_en, i.name_si, c.name_en AS category_name_en, c.name_si AS category_name_si,
                COUNT(DISTINCT b.id) AS booking_count, SUM(bi.quantity) AS booked_qty, SUM(bi.dispatched_qty) AS dispatched_qty,
                SUM(bi.set_qty) AS set_qty,
                -- ADR 0011: units in sets are counted above, but their rent is the set's and not the item's.
                SUM((bi.quantity - bi.set_qty) * bi.unit_price_cents) AS rent_cents
         FROM booking_items AS bi JOIN bookings AS b ON b.id = bi.booking_id JOIN items AS i ON i.id = bi.item_id
         JOIN categories AS c ON c.id = i.category_id ${where}
         GROUP BY i.id ORDER BY rent_cents DESC, i.code`, params,
      );
    },

    overdueLines: ({ customerId } = {}) => all(
      `SELECT b.id AS booking_id, b.ref, b.return_date, b.event_name, cu.name AS customer_name, cu.phone AS customer_phone,
              bi.item_code, bi.name_en, bi.name_si, bi.out_qty
       FROM booking_items AS bi JOIN bookings AS b ON b.id = bi.booking_id JOIN customers AS cu ON cu.id = b.customer_id
       WHERE bi.out_qty > 0 AND b.return_date < :today AND (:customerId IS NULL OR cu.id = :customerId)
       ORDER BY b.return_date, b.id, bi.sort_order`, { today: context.today(), customerId: customerId ?? null },
    ),

    incidents({ customerId, itemId, ...period }) {
      const { where, params } = buildWhere([
        [true, "l.voided_at IS NULL AND l.type <> 'missing'"],
        ...inPeriod('l.reported_on', period),
        [Boolean(customerId), 'cu.id = :customerId', { customerId }],
        [Boolean(itemId), 'l.item_id = :itemId', { itemId }],
      ]);
      return all(
        `SELECT l.id, l.ref, l.type, l.reported_on, l.quantity, l.charge_status, l.recovered_qty, l.repaired_qty, l.written_off_qty,
                bi.item_code, bi.name_en, bi.name_si, b.id AS booking_id, b.ref AS booking_ref, cu.name AS customer_name,
                (SELECT IFNULL(SUM(iif(a.type = 'replacement_charge', a.amount_cents, -a.amount_cents)), 0)
                   FROM booking_adjustments AS a WHERE a.loss_id = l.id) AS charged_cents
         FROM item_losses AS l JOIN booking_items AS bi ON bi.id = l.booking_item_id JOIN bookings AS b ON b.id = l.booking_id
         JOIN customers AS cu ON cu.id = b.customer_id ${where} ORDER BY l.reported_on, l.id`, params,
      );
    },

    // --- Today ---------------------------------------------------------------------

    // Every booking, so each figure of the view is read once into `o` and added up from there
    // (docs/DATABASE_DESIGN.md section 4). Joined to the view itself, each SUM would read the lines again.
    todayCounts: ({ until }) => one(
      `WITH o AS MATERIALIZED (SELECT booking_id, out_qty, remaining_qty FROM v_booking_operations)
       SELECT IFNULL(SUM(b.status IN ('confirmed', 'completed') AND b.event_date = :today), 0) AS events_today,
              MIN(iif(b.status = 'confirmed' AND b.event_date = :today, b.required_time, NULL)) AS first_time_today,
              IFNULL(SUM(b.status = 'confirmed' AND b.event_date BETWEEN :today AND :until), 0) AS upcoming,
              IFNULL(SUM(b.status = 'confirmed'), 0) AS confirmed,
              IFNULL(SUM(o.out_qty), 0) AS out_units, IFNULL(SUM(o.out_qty > 0), 0) AS out_bookings,
              IFNULL(SUM(iif(b.return_date = :today, o.out_qty, 0)), 0) AS due_units,
              IFNULL(SUM(o.out_qty > 0 AND b.return_date = :today), 0) AS due_bookings,
              IFNULL(SUM(iif(b.return_date < :today, o.out_qty, 0)), 0) AS overdue_units,
              IFNULL(SUM(o.out_qty > 0 AND b.return_date < :today), 0) AS overdue_bookings,
              IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0 AND b.dispatch_date <= :today), 0) AS dispatch_bookings
       FROM bookings AS b JOIN o ON o.booking_id = b.id`, { today: context.today(), until },
    ),

    /**
     * Units recorded as missing and still open on bookings past their return date. They are part of
     * `overdue_units`, so the dashboard can say "14 overdue, 3 missing" (KI-05).
     */
    overdueMissing: () => one(
      `SELECT IFNULL(SUM(l.quantity - l.found_qty - l.confirmed_lost_qty), 0) AS overdue_missing_units
       FROM item_losses AS l JOIN bookings AS b ON b.id = l.booking_id
       WHERE l.type = 'missing' AND l.voided_at IS NULL AND l.found_qty + l.confirmed_lost_qty < l.quantity
         AND b.return_date < :today`, { today: context.today() },
    ),

    /**
     * Bookings with units to collect by a date. Units recorded as missing are not among them:
     * the customer has until the agreed deadline for those (Q13), and `openMissing` lists them.
     */
    outUntil: ({ until }) => all(
      `SELECT * FROM (
         SELECT ${BOOKING_COLUMNS}, o.out_qty - (SELECT IFNULL(SUM(l.quantity - l.found_qty - l.confirmed_lost_qty), 0) FROM item_losses AS l
             WHERE l.booking_id = b.id AND l.type = 'missing' AND l.voided_at IS NULL) AS collect_qty
         FROM ${BOOKING_FROM} WHERE o.out_qty > 0 AND b.return_date <= :until)
       WHERE collect_qty > 0 ORDER BY return_date, booking_id`, { until },
    ),

    openMissing: ({ until }) => all(
      `SELECT l.id, l.ref, l.deadline_on, l.quantity - l.found_qty - l.confirmed_lost_qty AS open_qty, bi.name_en, bi.name_si,
              b.id AS booking_id, b.ref AS booking_ref, cu.name AS customer_name, cu.phone AS customer_phone
       FROM item_losses AS l JOIN booking_items AS bi ON bi.id = l.booking_item_id JOIN bookings AS b ON b.id = l.booking_id
       JOIN customers AS cu ON cu.id = b.customer_id
       WHERE l.type = 'missing' AND l.voided_at IS NULL AND l.found_qty + l.confirmed_lost_qty < l.quantity AND l.deadline_on <= :until
       ORDER BY l.deadline_on, l.id`, { until },
    ),
  };
}
