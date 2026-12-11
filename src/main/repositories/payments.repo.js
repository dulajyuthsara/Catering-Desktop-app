import { likePattern } from '../../shared/text.js';
import { customerSearch } from './customers.repo.js';
import { buildOrder, buildWhere, listPage, toRecord, toRecords } from './query.js';

/** F-07, F-09: what one entry adds to the money received and to the money returned. Reports use the same two. */
export const RECEIVED = "CASE p.type WHEN 'payment' THEN p.amount_cents WHEN 'payment_reversal' THEN -p.amount_cents ELSE 0 END";
export const REFUNDED = "CASE p.type WHEN 'refund' THEN p.amount_cents WHEN 'refund_reversal' THEN -p.amount_cents ELSE 0 END";

const COLUMNS = `p.id, p.ref, p.booking_id, p.type, p.amount_cents, p.signed_cents, p.entry_date, p.method, p.reference,
  p.cheque_number, p.cheque_bank, p.notes, p.reason, p.reverses_id, p.operator, p.created_at,
  original.ref AS reverses_ref, reversal.id AS reversed_by_id, reversal.ref AS reversed_by_ref`;
const JOINS = `LEFT JOIN payments AS original ON original.id = p.reverses_id
  LEFT JOIN payments AS reversal ON reversal.reverses_id = p.id`;
const FROM = `payments AS p JOIN bookings AS b ON b.id = p.booking_id JOIN customers AS cu ON cu.id = b.customer_id ${JOINS}`;

const SORTS = { date: 'p.entry_date', booking: 'b.id', customer: 'cu.name COLLATE NOCASE', amount: 'p.amount_cents' };

/** What is left of a charge after the credits that take it back. Null for anything else. */
const OPEN_CENTS = `CASE WHEN a.type IN ('replacement_charge', 'cancellation_charge') THEN a.amount_cents
  - (SELECT IFNULL(SUM(c.amount_cents), 0) FROM booking_adjustments AS c WHERE c.credits_id = a.id) END`;

const TYPES = {
  payments: "p.type = 'payment'",
  refunds: "p.type = 'refund'",
  reversals: "p.type IN ('payment_reversal', 'refund_reversal')",
};

export function createPaymentRepository(context) {
  function conditionsOf({ search = '', from, to, method, type = 'all', customerId, bookingId }) {
    const match = customerSearch(search);
    return [
      [Boolean(from), 'p.entry_date >= :from', { from }],
      [Boolean(to), 'p.entry_date <= :to', { to }],
      [Boolean(method), 'p.method = :method', { method }],
      [type !== 'all', TYPES[type]],
      [Boolean(customerId), 'b.customer_id = :customerId', { customerId }],
      [Boolean(bookingId), 'p.booking_id = :bookingId', { bookingId }],
      [search !== '', `b.search_key LIKE :term ESCAPE '\\' OR p.ref LIKE :term ESCAPE '\\' OR p.reference LIKE :term ESCAPE '\\'
         OR p.cheque_number LIKE :term ESCAPE '\\' OR ${match.sql}`, { term: likePattern(search), ...match.params }],
    ];
  }

  return {
    find: (id) => toRecord(context.sql(`SELECT ${COLUMNS} FROM payments AS p ${JOINS} WHERE p.id = ?`).get(id)),

    /** F-07: the type gives the direction, so totals never depend on a stored sign. */
    list(filter) {
      const conditions = conditionsOf(filter);
      const page = listPage(context, {
        select: `${COLUMNS}, b.ref AS booking_ref, b.event_name, cu.id AS customer_id, cu.name AS customer_name`,
        from: FROM, conditions, filter, order: buildOrder(SORTS, filter, 'p.entry_date DESC, p.id DESC'),
      });
      const { where, params } = buildWhere(conditions);
      const totals = toRecord(context.sql(
        `SELECT IFNULL(SUM(${RECEIVED}), 0) AS received_cents, IFNULL(SUM(${REFUNDED}), 0) AS refunded_cents,
                IFNULL(SUM(p.signed_cents), 0) AS net_cents
         FROM ${FROM} ${where}`,
      ).get(params));
      return { ...page, totals };
    },

    entriesOf: (bookingId) => toRecords(context.sql(
      `SELECT ${COLUMNS} FROM payments AS p ${JOINS} WHERE p.booking_id = ? ORDER BY p.entry_date, p.id`,
    ).all(bookingId)),

    hasEntries: (bookingId) => context.sql(
      'SELECT EXISTS (SELECT 1 FROM payments WHERE booking_id = ?) AS used',
    ).get(bookingId).used === 1,

    insert: (entry) => Number(context.sql(
      `INSERT INTO payments (ref, booking_id, type, amount_cents, entry_date, method, reference, cheque_number, cheque_bank,
         notes, reason, reverses_id, operator, created_at)
       VALUES (:ref, :bookingId, :type, :amountCents, :entryDate, :method, :reference, :chequeNumber, :chequeBank,
         :notes, :reason, :reversesId, :operator, :now)`,
    ).run({ reference: '', chequeNumber: '', chequeBank: '', notes: '', reason: '', reversesId: null, ...entry }).lastInsertRowid),

    insertAdjustment: (entry) => Number(context.sql(
      `INSERT INTO booking_adjustments (ref, booking_id, type, amount_cents, description, name_si, quantity, unit_cents, reason,
         loss_id, credits_id, entry_date, operator, created_at)
       VALUES (:ref, :bookingId, :type, :amountCents, :description, :nameSi, :quantity, :unitCents, :reason, :lossId, :creditsId,
         :entryDate, :operator, :now)`,
    ).run({ nameSi: '', quantity: 1, reason: '', lossId: null, creditsId: null, ...entry }).lastInsertRowid),

    /**
     * With the active invoice each entry is on, if any. A charge says how much of it is
     * still charged, and a credit names the charge it takes back.
     */
    adjustmentsOf: (bookingId) => toRecords(context.sql(
      `SELECT a.id, a.ref, a.type, a.amount_cents, a.description, a.name_si, a.quantity, a.unit_cents, a.reason, a.loss_id,
              l.ref AS loss_ref, l.type AS loss_type, a.entry_date, a.operator, a.created_at, a.credits_id,
              charge.ref AS credits_ref, ${OPEN_CENTS} AS open_cents,
              (SELECT i.number FROM invoice_lines AS il JOIN invoices AS i ON i.id = il.invoice_id
                WHERE il.adjustment_id = a.id
                  AND NOT EXISTS (SELECT 1 FROM invoice_adjustments AS v WHERE v.invoice_id = i.id AND v.type = 'void')
                LIMIT 1) AS invoice_number
       FROM booking_adjustments AS a LEFT JOIN item_losses AS l ON l.id = a.loss_id
         LEFT JOIN booking_adjustments AS charge ON charge.id = a.credits_id
       WHERE a.booking_id = ? ORDER BY a.id`,
    ).all(bookingId)),

    findCharge: (id) => toRecord(context.sql(
      `SELECT a.id, a.ref, a.booking_id, a.type, a.amount_cents, a.description, a.name_si, a.loss_id, ${OPEN_CENTS} AS open_cents
       FROM booking_adjustments AS a WHERE a.id = ?`,
    ).get(id)),

    /** The charge of one incident, with what is left of it. */
    chargeOfLoss: (lossId) => toRecord(context.sql(
      `SELECT a.id, a.ref, a.amount_cents, ${OPEN_CENTS} AS open_cents
       FROM booking_adjustments AS a WHERE a.loss_id = ? AND a.type = 'replacement_charge'`,
    ).get(lossId)),
  };
}
