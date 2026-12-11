import { schemaVersion } from './migrator.js';

/**
 * Checks that the stored records agree with each other. Used after migrations and
 * restores, in the backup verifier and after every randomized test step.
 */

export function checkStructure(db, { quick = false } = {}) {
  const problems = [];
  const result = db.pragma(quick ? 'quick_check' : 'integrity_check', { simple: true });
  if (result !== 'ok') problems.push(`File check: ${result}`);
  const references = db.pragma('foreign_key_check');
  if (references.length > 0) problems.push(`${references.length} broken references`);
  return problems;
}

/** The booking totals other than equipment, the same at every version. */
const OTHER_TOTALS = `
      OR b.catering_total_cents <> (SELECT IFNULL(SUM(servings * agreed_price_cents), 0) FROM booking_menus WHERE booking_id = b.id)
      OR b.extras_total_cents <> (SELECT IFNULL(SUM(amount_cents), 0) FROM booking_extras WHERE booking_id = b.id)`;

/**
 * Each query returns rows only when something does not reconcile. A check that reads
 * something a migration added says from which schema version it applies (`since`), and one
 * it replaced up to which (`before`). So a backup made by an older version, which the
 * restore and the pre-migration backup check at its own version, keeps every check that
 * applies to it.
 */
const RECONCILIATION = [
  ['Stock does not equal its movements (I-02)', `
    SELECT i.id FROM items AS i
    LEFT JOIN (SELECT item_id, SUM(on_hand_delta) AS h, SUM(damaged_delta) AS d, SUM(out_delta) AS o
               FROM stock_movements GROUP BY item_id) AS m ON m.item_id = i.id
    WHERE i.on_hand_qty <> IFNULL(m.h, 0) OR i.damaged_qty <> IFNULL(m.d, 0) OR i.out_qty <> IFNULL(m.o, 0)`],
  ['Units out do not equal what bookings hold (I-08)', `
    SELECT i.id FROM items AS i
    LEFT JOIN (SELECT item_id, SUM(out_qty) AS held FROM booking_items GROUP BY item_id) AS b ON b.item_id = i.id
    WHERE i.out_qty <> IFNULL(b.held, 0)`],
  ['Sent quantities do not equal the trips', `
    SELECT bi.id FROM booking_items AS bi
    LEFT JOIN (SELECT booking_item_id, SUM(quantity) AS q FROM dispatch_trip_items GROUP BY booking_item_id) AS t
      ON t.booking_item_id = bi.id
    WHERE bi.dispatched_qty <> IFNULL(t.q, 0)`],
  ['Collected quantities do not equal the trips', `
    SELECT bi.id FROM booking_items AS bi
    LEFT JOIN (SELECT booking_item_id, SUM(good_qty) AS g, SUM(damaged_qty) AS d
               FROM return_trip_items GROUP BY booking_item_id) AS t ON t.booking_item_id = bi.id
    WHERE bi.returned_good_qty <> IFNULL(t.g, 0) OR bi.returned_damaged_qty <> IFNULL(t.d, 0)`],
  ['Lost quantities do not equal the incidents (I-11)', `
    SELECT bi.id FROM booking_items AS bi
    LEFT JOIN (SELECT booking_item_id, SUM(quantity) AS q FROM item_losses WHERE type = 'lost' GROUP BY booking_item_id) AS t
      ON t.booking_item_id = bi.id
    WHERE bi.lost_qty <> IFNULL(t.q, 0)`],
  ['More units are marked missing than are out (I-10)', `
    SELECT bi.id FROM booking_items AS bi
    JOIN (SELECT booking_item_id, SUM(quantity - found_qty - confirmed_lost_qty) AS q FROM item_losses
          WHERE type = 'missing' AND voided_at IS NULL GROUP BY booking_item_id) AS t ON t.booking_item_id = bi.id
    WHERE t.q > bi.out_qty`],
  ['More damage is open than units are marked damaged (I-09)', `
    SELECT i.id FROM items AS i
    JOIN (SELECT item_id, SUM(quantity - repaired_qty - written_off_qty) AS q FROM item_losses
          WHERE type = 'damaged' AND voided_at IS NULL GROUP BY item_id) AS t ON t.item_id = i.id
    WHERE t.q > i.damaged_qty`],
  ['A booking total does not equal its lines', `
    SELECT b.id FROM bookings AS b WHERE
      b.rental_total_cents <> (SELECT IFNULL(SUM(quantity * unit_price_cents), 0) FROM booking_items WHERE booking_id = b.id)
      ${OTHER_TOTALS}`, { before: 4 }],
  // ADR 0011: an item line charges only its units outside sets, and each set line charges its own price.
  ['A booking total does not equal its lines', `
    SELECT b.id FROM bookings AS b WHERE
      b.rental_total_cents <>
        (SELECT IFNULL(SUM((quantity - set_qty) * unit_price_cents), 0) FROM booking_items WHERE booking_id = b.id)
        + (SELECT IFNULL(SUM(quantity * unit_price_cents), 0) FROM booking_sets WHERE booking_id = b.id)
      ${OTHER_TOTALS}`, { since: 4 }],
  ['Units booked in sets do not equal the sets (ADR 0011)', `
    WITH held AS (
      SELECT booking_id, item_id, SUM(set_qty) AS qty FROM booking_items WHERE set_qty > 0 GROUP BY booking_id, item_id
    ), booked AS (
      SELECT bs.booking_id, bsi.item_id, SUM(bs.quantity * bsi.quantity) AS qty
      FROM booking_sets AS bs JOIN booking_set_items AS bsi ON bsi.booking_set_id = bs.id GROUP BY bs.booking_id, bsi.item_id
    )
    SELECT h.booking_id FROM held AS h LEFT JOIN booked AS s ON s.booking_id = h.booking_id AND s.item_id = h.item_id
    WHERE h.qty IS NOT s.qty
    UNION ALL
    SELECT s.booking_id FROM booked AS s LEFT JOIN held AS h ON h.booking_id = s.booking_id AND h.item_id = s.item_id
    WHERE h.qty IS NULL`, { since: 4 }],
  ['A booked set has no items (ADR 0011)', `
    SELECT bs.id FROM booking_sets AS bs
    WHERE NOT EXISTS (SELECT 1 FROM booking_set_items AS bsi WHERE bsi.booking_set_id = bs.id)`, { since: 4 }],
  ['An invoice total does not equal its lines', `
    SELECT i.id FROM invoices AS i
    WHERE i.total_cents <> (SELECT IFNULL(SUM(amount_cents), 0) FROM invoice_lines WHERE invoice_id = i.id)`],
  ['A charge does not match its incident (F-11)', `
    SELECT l.id FROM item_losses AS l
    LEFT JOIN booking_adjustments AS a ON a.loss_id = l.id AND a.type = 'replacement_charge'
    WHERE (l.charge_status = 'charged') <> (a.id IS NOT NULL)`],
  ['Credits are larger than the charge they take back', `
    SELECT c.id FROM booking_adjustments AS c JOIN booking_adjustments AS a ON a.credits_id = c.id
    GROUP BY c.id HAVING SUM(a.amount_cents) > c.amount_cents`],
  ['Price reductions are larger than the agreed price', `
    SELECT b.id FROM bookings AS b WHERE b.status IN ('confirmed', 'completed') AND b.contract_total_cents
      < (SELECT IFNULL(SUM(amount_cents), 0) FROM booking_adjustments WHERE booking_id = b.id AND type = 'price_credit')`],
  ['The next invoice number is already in use (F-03)', `
    SELECT 1 FROM number_sequences WHERE name = 'invoice'
      AND last_value < (SELECT IFNULL(MAX(sequence), 0) FROM invoices)`],
];

export function checkReconciliation(db) {
  const version = schemaVersion(db);
  return RECONCILIATION
    .filter(([, , { since = 0, before = Infinity } = {}]) => version >= since && version < before)
    .map(([label, sql]) => ({ label, rows: db.prepare(sql).all() }))
    .filter(({ rows }) => rows.length > 0)
    .map(({ label, rows }) => `${label}: ${rows.length}`);
}

const COUNTED_TABLES = [
  'customers', 'bookings', 'booking_items', 'booking_menus', 'items', 'stock_movements', 'menu_items',
  'dispatch_trips', 'return_trips', 'item_losses', 'booking_adjustments', 'payments', 'invoices',
  'expenses', 'activity_logs',
];

/** Totals stored with a backup and compared after a restore or migration. */
export function keyFigures(db) {
  const counts = {};
  for (const table of COUNTED_TABLES) {
    counts[table] = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  }
  const one = (sql) => Object.values(db.prepare(sql).get())[0];
  return {
    counts,
    netReceivedCents: one('SELECT IFNULL(SUM(signed_cents), 0) FROM payments'),
    expensesCents: one('SELECT IFNULL(SUM(signed_cents), 0) FROM expenses'),
    invoicedCents: one('SELECT IFNULL(SUM(total_cents), 0) FROM invoices'),
    highestInvoice: one('SELECT IFNULL(MAX(sequence), 0) FROM invoices'),
    unitsOwned: one('SELECT IFNULL(SUM(owned_qty), 0) FROM items'),
    unitsOut: one('SELECT IFNULL(SUM(out_qty), 0) FROM items'),
  };
}
