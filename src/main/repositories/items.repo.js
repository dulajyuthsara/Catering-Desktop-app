import { likePattern } from '../../shared/text.js';
import { buildWhere, listPage, toRecord, toRecords } from './query.js';

const ITEM_COLUMNS = `i.id, i.code, i.name_en, i.name_si, i.category_id, c.name_en AS category_name_en,
  c.name_si AS category_name_si, i.description, i.rental_price_cents, i.replacement_price_cents,
  i.low_stock_threshold, i.on_hand_qty, i.damaged_qty, i.out_qty, i.owned_qty, i.version, i.archived_at,
  i.created_at, i.updated_at`;
const ITEM_FROM = 'items AS i JOIN categories AS c ON c.id = i.category_id';

/** What each booking holds of each item. Drafts hold nothing (I-03). */
const COMMITTED = `
  SELECT bi.item_id, bi.booking_id, b.dispatch_date AS "from", b.return_date AS "to",
         SUM(bi.out_qty) AS out, SUM(IFNULL(m.open_qty, 0)) AS missing,
         SUM(iif(b.status = 'confirmed', bi.quantity - bi.dispatched_qty, 0)) AS remaining
  FROM booking_items AS bi JOIN bookings AS b ON b.id = bi.booking_id
  LEFT JOIN (SELECT booking_item_id, SUM(quantity - found_qty - confirmed_lost_qty) AS open_qty FROM item_losses
             WHERE type = 'missing' AND voided_at IS NULL GROUP BY booking_item_id) AS m ON m.booking_item_id = bi.id`;
/** A line holds units while some are out, or while a confirmed booking has some still to send. */
const COMMITMENTS = `${COMMITTED}
  WHERE (bi.out_qty > 0 OR (b.status = 'confirmed' AND bi.quantity > bi.dispatched_qty AND b.return_date >= :today))`;
/**
 * The same lines for every item. Each half of the condition above is found on its own, so the
 * second one can use the booking status instead of reading every line ever booked.
 */
const ALL_COMMITMENTS = `${COMMITTED}
  WHERE bi.id IN (
    SELECT id FROM booking_items WHERE out_qty > 0
    UNION
    SELECT line.id FROM bookings AS booking JOIN booking_items AS line ON line.booking_id = booking.id
    WHERE booking.status = 'confirmed' AND line.quantity > line.dispatched_qty AND booking.return_date >= :today)`;

export function createItemRepository(context) {
  return {
    find: (id) => toRecord(context.sql(`SELECT ${ITEM_COLUMNS} FROM ${ITEM_FROM} WHERE i.id = ?`).get(id)),

    findByCode: (code) => toRecord(context.sql('SELECT id, code FROM items WHERE code = ?').get(code)),

    /** Every match. A rental business has hundreds of items, not millions. */
    search({ search = '', categoryId = null, status = 'active' } = {}) {
      const { where, params } = buildWhere([
        [status === 'active', 'i.archived_at IS NULL'],
        [status === 'archived', 'i.archived_at IS NOT NULL'],
        [categoryId !== null, 'i.category_id = :categoryId', { categoryId }],
        [search !== '', "i.search_key LIKE :search ESCAPE '\\'", { search: likePattern(search) }],
      ]);
      return toRecords(context.sql(
        `SELECT ${ITEM_COLUMNS} FROM ${ITEM_FROM} ${where}
         ORDER BY iif(i.name_en = '', i.name_si, i.name_en) COLLATE NOCASE, i.id`,
      ).all(params));
    },

    insert: (item) => Number(context.sql(
      `INSERT INTO items (code, name_en, name_si, category_id, description, rental_price_cents,
         replacement_price_cents, low_stock_threshold, search_key, created_at, updated_at)
       VALUES (:code, :nameEn, :nameSi, :categoryId, :description, :rentalPriceCents,
         :replacementPriceCents, :lowStockThreshold, :searchKey, :now, :now)`,
    ).run(item).lastInsertRowid),

    update: (item) => context.sql(
      `UPDATE items SET code = :code, name_en = :nameEn, name_si = :nameSi, category_id = :categoryId,
         description = :description, rental_price_cents = :rentalPriceCents,
         replacement_price_cents = :replacementPriceCents, low_stock_threshold = :lowStockThreshold,
         search_key = :searchKey, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run(item).changes,

    setArchived: ({ id, archivedAt, now }) => context.sql(
      'UPDATE items SET archived_at = ?, version = version + 1, updated_at = ? WHERE id = ?',
    ).run(archivedAt, now, id).changes,

    remove: (id) => context.sql('DELETE FROM items WHERE id = ?').run(id).changes,

    isReferenced: (id) => context.sql(
      `SELECT EXISTS (SELECT 1 FROM booking_items WHERE item_id = :id)
           OR EXISTS (SELECT 1 FROM stock_movements WHERE item_id = :id)
           OR EXISTS (SELECT 1 FROM equipment_set_items WHERE item_id = :id) AS used`,
    ).get({ id }).used === 1,

    /** The only way a stock quantity changes. The trigger applies it to the item. */
    insertMovement: (movement) => Number(context.sql(
      `INSERT INTO stock_movements (item_id, type, on_hand_delta, damaged_delta, out_delta, reason, moved_on,
         booking_id, dispatch_trip_id, return_trip_id, loss_id, operator, created_at)
       VALUES (:itemId, :type, :onHandDelta, :damagedDelta, :outDelta, :reason, :movedOn,
         :bookingId, :dispatchTripId, :returnTripId, :lossId, :operator, :now)`,
    ).run({
      onHandDelta: 0, damagedDelta: 0, outDelta: 0, reason: '',
      bookingId: null, dispatchTripId: null, returnTripId: null, lossId: null, ...movement,
    }).lastInsertRowid),

    movements: (filter) => listPage(context, {
      select: `m.id, m.type, m.on_hand_delta, m.damaged_delta, m.out_delta, m.reason, m.moved_on, m.operator, m.created_at,
        m.item_id, i.code AS item_code, i.name_en, i.name_si, m.booking_id, b.ref AS booking_ref,
        COALESCE(d.ref, r.ref, l.ref) AS source_ref`,
      from: `stock_movements AS m JOIN items AS i ON i.id = m.item_id
        LEFT JOIN bookings AS b ON b.id = m.booking_id
        LEFT JOIN dispatch_trips AS d ON d.id = m.dispatch_trip_id
        LEFT JOIN return_trips AS r ON r.id = m.return_trip_id
        LEFT JOIN item_losses AS l ON l.id = m.loss_id`,
      conditions: [[Boolean(filter.itemId), 'm.item_id = :itemId', { itemId: filter.itemId }]],
      order: 'ORDER BY m.id DESC',
      filter,
    }),

    commitments: (today) => context.sql(
      `${ALL_COMMITMENTS} GROUP BY bi.item_id, bi.booking_id ORDER BY bi.item_id, bi.booking_id`,
    ).all({ today }),

    commitmentsOf: (itemId, today) => context.sql(
      `${COMMITMENTS} AND bi.item_id = :itemId GROUP BY bi.item_id, bi.booking_id`,
    ).all({ today, itemId }),

    /** Who holds the units, with a phone number, because staff resolve it by calling (Q9). */
    bookingContacts(bookingIds) {
      const statement = context.sql(
        `SELECT b.id AS booking_id, b.ref, b.status, b.event_name, b.event_date, b.dispatch_date, b.return_date,
                cu.id AS customer_id, cu.name AS customer_name, cu.phone AS customer_phone
         FROM bookings AS b JOIN customers AS cu ON cu.id = b.customer_id WHERE b.id = ?`,
      );
      return new Map(bookingIds.map((id) => [id, toRecord(statement.get(id))]));
    },

    overriddenBookings: (itemId) => new Set(context.sql(
      'SELECT DISTINCT booking_id FROM booking_overrides WHERE item_id = ?',
    ).all(itemId).map((row) => row.booking_id)),

    /** Bookings that hold or reserve this item, soonest first. */
    currentBookings: (itemId) => toRecords(context.sql(
      `SELECT b.id AS booking_id, b.ref, b.status, b.event_name, b.event_date, b.dispatch_date, b.return_date,
              cu.name AS customer_name, cu.phone AS customer_phone,
              SUM(bi.quantity) AS quantity, SUM(bi.out_qty) AS out_qty,
              SUM(iif(b.status = 'confirmed', bi.quantity - bi.dispatched_qty, 0)) AS remaining_qty
       FROM booking_items AS bi JOIN bookings AS b ON b.id = bi.booking_id JOIN customers AS cu ON cu.id = b.customer_id
       WHERE bi.item_id = ? AND (bi.out_qty > 0 OR (b.status = 'confirmed' AND bi.quantity > bi.dispatched_qty))
       GROUP BY b.id ORDER BY b.dispatch_date, b.id LIMIT 100`,
    ).all(itemId)),

    lostTotal: (itemId) => context.sql(
      `SELECT IFNULL(SUM(quantity - recovered_qty), 0) AS n FROM item_losses WHERE item_id = ? AND type = 'lost'`,
    ).get(itemId).n,

    writtenOffTotal: (itemId) => context.sql(
      `SELECT IFNULL(-SUM(damaged_delta), 0) AS n FROM stock_movements WHERE item_id = ? AND type = 'write_off'`,
    ).get(itemId).n,
  };
}
