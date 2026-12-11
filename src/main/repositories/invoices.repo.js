import { likePattern } from '../../shared/text.js';
import { countBookings } from './bookings.repo.js';
import { customerSearch } from './customers.repo.js';
import { buildOrder, buildWhere, listPage, toRecord, toRecords } from './query.js';

const COLUMNS = `i.id, i.sequence, i.number, i.booking_id, i.kind, i.related_invoice_id, i.booking_revision, i.issue_date,
  i.total_cents, i.template_version, i.operator, i.issued_at,
  a.id IS NOT NULL AS is_void, a.reason AS void_reason, a.created_at AS voided_at, a.operator AS voided_by,
  related.number AS related_number,
  (SELECT r.number FROM invoices AS r WHERE r.related_invoice_id = i.id AND r.kind = 'standard' ORDER BY r.id DESC LIMIT 1) AS replaced_by_number`;
const JOINS = `LEFT JOIN invoice_adjustments AS a ON a.invoice_id = i.id AND a.type = 'void'
  LEFT JOIN invoices AS related ON related.id = i.related_invoice_id`;
const FROM = `invoices AS i JOIN bookings AS b ON b.id = i.booking_id JOIN customers AS cu ON cu.id = b.customer_id
  JOIN v_booking_operations AS o ON o.booking_id = b.id JOIN v_booking_balances AS v ON v.booking_id = b.id ${JOINS}`;

const SORTS = { number: 'i.sequence', date: 'i.issue_date', customer: 'cu.name COLLATE NOCASE', total: 'i.total_cents' };

const toInvoice = (record) => record && { ...record, isVoid: record.isVoid === 1 };

export function createInvoiceRepository(context) {
  function conditionsOf({ view = 'all', search = '', from, to, customerId }) {
    const match = customerSearch(search);
    return [
      [view === 'issued', 'a.id IS NULL'],
      [view === 'void', 'a.id IS NOT NULL'],
      [Boolean(from), 'i.issue_date >= :from', { from }],
      [Boolean(to), 'i.issue_date <= :to', { to }],
      [Boolean(customerId), 'b.customer_id = :customerId', { customerId }],
      [search !== '', `i.number LIKE :term ESCAPE '\\' OR b.search_key LIKE :term ESCAPE '\\' OR ${match.sql}`,
        { term: likePattern(search), ...match.params }],
    ];
  }

  return {
    find: (id) => toInvoice(toRecord(context.sql(`SELECT ${COLUMNS} FROM invoices AS i ${JOINS} WHERE i.id = ?`).get(id))),

    /** The stored text itself, so a reprint reads exactly what was issued (F-04). */
    snapshot: (id) => toRecord(context.sql('SELECT snapshot_json, snapshot_sha256 FROM invoices WHERE id = ?').get(id)),

    list(filter) {
      const conditions = conditionsOf(filter);
      const page = listPage(context, {
        select: `${COLUMNS}, b.ref AS booking_ref, b.event_name, b.event_date, cu.id AS customer_id, cu.name AS customer_name,
          v.received_cents, v.outstanding_cents, v.payment_status, o.invoice_status`,
        from: FROM, conditions, filter, order: buildOrder(SORTS, filter, 'i.sequence DESC'),
      });
      const { where, params } = buildWhere(conditions);
      const totals = toRecord(context.sql(
        `SELECT IFNULL(SUM(iif(a.id IS NULL, i.total_cents, 0)), 0) AS invoiced_cents FROM ${FROM} ${where}`,
      ).get(params));
      return { ...page, rows: page.rows.map(toInvoice), totals };
    },

    counts: () => toRecord(context.sql(
      `SELECT IFNULL(SUM(a.id IS NULL), 0) AS issued, IFNULL(SUM(a.id IS NOT NULL), 0) AS void FROM invoices AS i ${JOINS}`,
    ).get()),

    /** PC-24: bookings to bill, and bookings whose invoice no longer matches. Counted as the bookings list counts them. */
    bookingCounts: () => ({
      ready: countBookings(context, { view: 'ready' }),
      outdated: countBookings(context, { invoice: 'outdated' }),
    }),

    listOf: (bookingId) => toRecords(context.sql(
      `SELECT ${COLUMNS} FROM invoices AS i ${JOINS} WHERE i.booking_id = ? ORDER BY i.sequence`,
    ).all(bookingId)).map(toInvoice),

    insert(invoice, lines) {
      const id = Number(context.sql(
        `INSERT INTO invoices (sequence, number, booking_id, kind, related_invoice_id, booking_revision, issue_date, total_cents,
           snapshot_json, snapshot_sha256, template_version, operator, issued_at)
         VALUES (:sequence, :number, :bookingId, :kind, :relatedInvoiceId, :bookingRevision, :issueDate, :totalCents,
           :snapshotJson, :snapshotSha256, :templateVersion, :operator, :now)`,
      ).run(invoice).lastInsertRowid);
      const insertLine = context.sql(
        `INSERT INTO invoice_lines (invoice_id, section, description, description_si, quantity, unit_cents, amount_cents,
           adjustment_id, sort_order)
         VALUES (:invoiceId, :section, :description, :descriptionSi, :quantity, :unitCents, :amountCents, :adjustmentId, :sortOrder)`,
      );
      lines.forEach((line, sortOrder) => insertLine.run({
        invoiceId: id, section: line.section, description: line.description, descriptionSi: line.descriptionSi,
        quantity: line.quantity, unitCents: line.unitCents, amountCents: line.amountCents, adjustmentId: line.adjustmentId, sortOrder,
      }));
      return id;
    },

    insertVoid: ({ invoiceId, reason, operator, now }) => context.sql(
      "INSERT INTO invoice_adjustments (invoice_id, type, reason, operator, created_at) VALUES (?, 'void', ?, ?, ?)",
    ).run(invoiceId, reason, operator, now),
  };
}
