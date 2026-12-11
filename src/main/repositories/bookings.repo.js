import { likePattern } from '../../shared/text.js';
import { customerSearch } from './customers.repo.js';
import { buildOrder, buildWhere, listPage, toRecord, toRecords } from './query.js';

/** One booking with every status and the one balance (F-08). Needs `:today`. */
const SUMMARY = `b.id, b.ref, b.customer_id, b.status, b.event_name, b.event_date, b.required_time, b.venue, b.guest_count,
  b.transport_required, b.transport_note, b.instructions, b.catering_instructions,
  b.rental_start, b.rental_end, b.dispatch_date, b.return_date,
  b.catering_total_cents, b.rental_total_cents, b.transport_charge_cents, b.extras_total_cents, b.discount_cents,
  b.discount_bp, b.discount_reason, b.contract_total_cents, b.ingredients_ordered_at, b.cooking_started_at, b.served_at,
  b.revision, b.version, b.confirmed_at, b.completed_at, b.cancelled_at, b.created_by, b.created_at, b.updated_at,
  cu.ref AS customer_ref, cu.name AS customer_name, cu.phone AS customer_phone, cu.phone_alt AS customer_phone_alt,
  cu.address AS customer_address,
  o.has_catering, o.has_rental, o.booked_qty, o.dispatched_qty, o.settled_qty, o.out_qty, o.remaining_qty,
  o.active_invoice_count, o.billed_cents, o.display_status, o.catering_status, o.rental_status, o.invoice_status,
  v.price_cents, v.replacement_cents, v.cancellation_cents, v.charges_cents, v.price_credit_cents, v.credits_cents, v.billable_cents,
  v.paid_cents, v.refunded_cents, v.received_cents, v.outstanding_cents, v.payment_status,
  (o.out_qty > 0 AND b.return_date < :today) AS is_overdue`;

const FROM = `bookings AS b
  JOIN customers AS cu ON cu.id = b.customer_id
  JOIN v_booking_operations AS o ON o.booking_id = b.id
  JOIN v_booking_balances AS v ON v.booking_id = b.id`;

const SORTS = {
  ref: 'b.id',
  customer: 'cu.name COLLATE NOCASE',
  event: 'b.event_date',
  period: 'b.dispatch_date',
  total: 'b.contract_total_cents',
  owed: 'v.outstanding_cents',
};

/** The tabs of the bookings list. */
const VIEWS = {
  all: '1',
  drafts: "b.status = 'draft'",
  confirmed: "b.status = 'confirmed'", // also after the event, until somebody completes it
  upcoming: "b.status = 'confirmed' AND b.event_date >= :today",
  out: 'o.out_qty > 0',
  owes: 'v.outstanding_cents > 0',
  // PC-24: staff choose when to bill, so every unbilled booking stays in view.
  ready: `b.status <> 'draft' AND o.active_invoice_count = 0
    AND (b.status IN ('confirmed', 'completed') OR v.billable_cents > 0)`,
};

const FLAGS = ['transportRequired', 'hasCatering', 'hasRental', 'isOverdue'];

function toBooking(row) {
  const record = toRecord(row);
  if (record) for (const flag of FLAGS) if (flag in record) record[flag] = record[flag] === 1;
  return record;
}

const HEADER = {
  customer_id: 'customerId', event_name: 'eventName', event_date: 'eventDate', required_time: 'requiredTime',
  venue: 'venue', guest_count: 'guestCount', transport_required: 'transportRequired', transport_note: 'transportNote',
  instructions: 'instructions', catering_instructions: 'cateringInstructions',
  rental_start: 'rentalStart', rental_end: 'rentalEnd', dispatch_date: 'dispatchDate', return_date: 'returnDate',
  catering_total_cents: 'cateringTotalCents', rental_total_cents: 'rentalTotalCents',
  transport_charge_cents: 'transportChargeCents', extras_total_cents: 'extrasTotalCents',
  discount_cents: 'discountCents', discount_bp: 'discountBp', discount_reason: 'discountReason',
  contract_total_cents: 'contractTotalCents', search_key: 'searchKey',
};
/**
 * `discountBp` (migration 0005, PC-27) is a percentage discount in basis points (1000 = 10%),
 * or null for an amount in rupees or no discount. `discountCents` stays the amount that counts.
 * A caller that leaves it out writes null.
 */
const withHeaderDefaults = (booking) => ({ ...booking, discountBp: booking.discountBp ?? null });
const HEADER_COLUMNS = Object.keys(HEADER).join(', ');
const HEADER_VALUES = Object.values(HEADER).map((name) => `:${name}`).join(', ');
const HEADER_UPDATES = Object.entries(HEADER).map(([column, name]) => `${column} = :${name}`).join(', ');

function conditionsOf(filter) {
  const { search = '', view = 'all', status, eventFrom, eventTo, rental, payment, invoice, customerId, shortageIds } = filter;
  const match = customerSearch(search);
  return [
    [view !== 'all', VIEWS[view]],
    [Boolean(status), 'o.display_status = :status', { status }],
    [Boolean(eventFrom), 'b.event_date >= :eventFrom', { eventFrom }],
    [Boolean(eventTo), 'b.event_date <= :eventTo', { eventTo }],
    [rental === 'overdue', 'o.out_qty > 0 AND b.return_date < :today'],
    [Boolean(rental) && rental !== 'overdue', 'o.rental_status = :rental', { rental }],
    [Boolean(payment), 'v.payment_status = :payment', { payment }],
    [Boolean(invoice), 'o.invoice_status = :invoice', { invoice }],
    [Boolean(customerId), 'b.customer_id = :customerId', { customerId }],
    [Boolean(shortageIds), 'b.id IN (SELECT value FROM json_each(:shortageIds))', { shortageIds: JSON.stringify(shortageIds) }],
    [search !== '', `b.search_key LIKE :bookingSearch ESCAPE '\\' OR ${match.sql}`,
      { bookingSearch: likePattern(search), ...match.params }],
  ];
}

/**
 * How many bookings a filter of the bookings list holds: the same query as the list's own
 * `total`, without reading any booking or checking stock.
 */
export function countBookings(context, filter) {
  const { where, params } = buildWhere(conditionsOf(filter));
  return context.sql(`SELECT COUNT(*) AS n FROM ${FROM} ${where}`).get({ today: context.today(), ...params }).n;
}

export function createBookingRepository(context) {
  return {
    find: (id) => toBooking(context.sql(`SELECT ${SUMMARY} FROM ${FROM} WHERE b.id = :id`).get({ id, today: context.today() })),

    list(filter) {
      const today = context.today();
      const conditions = conditionsOf(filter);
      const page = listPage(context, {
        select: SUMMARY, from: FROM, conditions, filter, params: { today },
        order: buildOrder(SORTS, filter, filter.view === 'upcoming' ? 'b.event_date, b.id' : 'b.event_date DESC, b.id DESC'),
      });
      const { where, params } = buildWhere(conditions);
      const totals = toRecord(context.sql(
        `SELECT IFNULL(SUM(iif(b.status IN ('confirmed', 'completed'), b.contract_total_cents, 0)), 0) AS contract_cents,
                IFNULL(SUM(MAX(v.outstanding_cents, 0)), 0) AS owed_cents,
                IFNULL(SUM(MAX(-v.outstanding_cents, 0)), 0) AS credit_cents
         FROM ${FROM} ${where}`,
      ).get({ ...params, today }));
      return { ...page, rows: page.rows.map((row) => ({
        ...row, ...Object.fromEntries(FLAGS.filter((flag) => flag in row).map((flag) => [flag, row[flag] === 1])),
      })), totals };
    },

    counts: () => toRecord(context.sql(
      `SELECT COUNT(*) AS all_bookings, ${Object.entries(VIEWS).filter(([name]) => name !== 'all')
        .map(([name, sql]) => `IFNULL(SUM(${sql}), 0) AS ${name}`).join(', ')} FROM ${FROM}`,
    ).get({ today: context.today() })),

    /** Bookings with an event, a send-out or a collection inside the period. */
    between: ({ from, to }) => context.sql(
      `SELECT ${SUMMARY} FROM ${FROM}
       WHERE b.status <> 'cancelled' AND (b.event_date BETWEEN :from AND :to
          OR b.dispatch_date BETWEEN :from AND :to OR b.return_date BETWEEN :from AND :to)
          OR (b.status = 'cancelled' AND o.out_qty > 0 AND b.return_date BETWEEN :from AND :to)
       ORDER BY b.event_date, b.required_time, b.id`,
    ).all({ from, to, today: context.today() }).map(toBooking),

    insert: (booking) => Number(context.sql(
      `INSERT INTO bookings (ref, ${HEADER_COLUMNS}, created_by, created_at, updated_at)
       VALUES (:ref, ${HEADER_VALUES}, :operator, :now, :now)`,
    ).run(withHeaderDefaults(booking)).lastInsertRowid),

    update: (booking) => context.sql(
      `UPDATE bookings SET ${HEADER_UPDATES}, revision = revision + :revisionStep, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run(withHeaderDefaults(booking)).changes,

    setStatus: ({ id, status, column, now }) => context.sql(
      `UPDATE bookings SET status = :status,
         confirmed_at = iif(:column = 'confirmed_at', :now, confirmed_at),
         completed_at = CASE :column WHEN 'completed_at' THEN :now WHEN 'reopened' THEN NULL ELSE completed_at END,
         cancelled_at = iif(:column = 'cancelled_at', :now, cancelled_at),
         version = version + 1, updated_at = :now
       WHERE id = :id`,
    ).run({ id, status, column, now }).changes,

    setPreparation: (booking) => context.sql(
      `UPDATE bookings SET ingredients_ordered_at = :ingredientsOrderedAt, cooking_started_at = :cookingStartedAt,
         served_at = :servedAt, version = version + 1, updated_at = :now WHERE id = :id`,
    ).run(booking).changes,

    insertHistory: (entry) => context.sql(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, reason, operator, created_at)
       VALUES (:bookingId, :fromStatus, :toStatus, :reason, :operator, :now)`,
    ).run(entry),

    insertOverride: (entry) => context.sql(
      `INSERT INTO booking_overrides (booking_id, item_id, period_from, period_to, requested_qty, available_qty, short_qty,
         peak_date, reason, operator, created_at)
       VALUES (:bookingId, :itemId, :from, :to, :requestedQty, :availableQty, :shortQty, :peakDate, :reason, :operator, :now)`,
    ).run(entry),

    insertCancellation: (entry) => context.sql(
      `INSERT INTO booking_cancellations (booking_id, cancelled_on, reason, preparation_state, received_cents, charge_cents,
         payment_decision, notes, operator, created_at)
       VALUES (:bookingId, :cancelledOn, :reason, :preparationState, :receivedCents, :chargeCents, :paymentDecision,
         :notes, :operator, :now)`,
    ).run(entry),

    history: (bookingId) => toRecords(context.sql(
      `SELECT id, action, summary, reason, operator, created_at FROM activity_logs
       WHERE entity_type = 'booking' AND entity_id = ? ORDER BY id DESC LIMIT 500`,
    ).all(bookingId)),

    overrides: (bookingId) => toRecords(context.sql(
      `SELECT ov.*, i.code AS item_code, i.name_en, i.name_si FROM booking_overrides AS ov JOIN items AS i ON i.id = ov.item_id
       WHERE ov.booking_id = ? ORDER BY ov.id`,
    ).all(bookingId)),

    cancellation: (bookingId) => toRecord(context.sql('SELECT * FROM booking_cancellations WHERE booking_id = ?').get(bookingId)),

    // --- Lines -----------------------------------------------------------------

    rentalLines: (bookingId) => toRecords(context.sql(
      `SELECT bi.id, bi.item_id, bi.item_code, bi.name_en, bi.name_si, bi.quantity, bi.unit_price_cents,
              bi.catalogue_price_cents, bi.replacement_price_cents, bi.dispatched_qty, bi.returned_good_qty,
              bi.returned_damaged_qty, bi.lost_qty, bi.out_qty, bi.sort_order, bi.set_qty,
              (bi.quantity - bi.set_qty) * bi.unit_price_cents AS line_cents,
              i.on_hand_qty, i.rental_price_cents AS current_price_cents,
              i.replacement_price_cents AS current_replacement_price_cents, i.archived_at AS item_archived_at,
              EXISTS (SELECT 1 FROM dispatch_trip_items AS d WHERE d.booking_item_id = bi.id) AS has_trips
       FROM booking_items AS bi JOIN items AS i ON i.id = bi.item_id
       WHERE bi.booking_id = ? ORDER BY bi.sort_order, bi.id`,
    ).all(bookingId)),

    /**
     * `quantity` is every unit of the item, `setQty` the part of it that comes from sets
     * (ADR 0011). A caller without sets may leave `setQty` out: it is then 0.
     */
    insertRental: (line) => Number(context.sql(
      `INSERT INTO booking_items (booking_id, item_id, item_code, name_en, name_si, quantity, set_qty, unit_price_cents,
         catalogue_price_cents, replacement_price_cents, sort_order)
       VALUES (:bookingId, :itemId, :itemCode, :nameEn, :nameSi, :quantity, :setQty, :unitPriceCents, :cataloguePriceCents,
         :replacementPriceCents, :sortOrder)`,
    ).run({ setQty: 0, ...line }).lastInsertRowid),

    updateRental: (line) => context.sql(
      `UPDATE booking_items SET item_code = :itemCode, name_en = :nameEn, name_si = :nameSi, quantity = :quantity,
         set_qty = :setQty, unit_price_cents = :unitPriceCents, catalogue_price_cents = :cataloguePriceCents,
         replacement_price_cents = :replacementPriceCents, sort_order = :sortOrder
       WHERE id = :id AND booking_id = :bookingId`,
    ).run({ setQty: 0, ...line }).changes,

    removeRental: (id) => context.sql('DELETE FROM booking_items WHERE id = ?').run(id).changes,
    emptyRental: (id) => context.sql('UPDATE booking_items SET quantity = 0, set_qty = 0 WHERE id = ?').run(id).changes,

    /**
     * The booking's own copies of its sets (F-05). The names of a set's items are the
     * booking's own copies on its item line, and the catalogue's only if that line is gone.
     */
    setLines(bookingId) {
      const items = toRecords(context.sql(
        `SELECT bsi.booking_set_id, bsi.item_id, COALESCE(bi.item_code, i.code) AS item_code,
                COALESCE(bi.name_en, i.name_en) AS name_en, COALESCE(bi.name_si, i.name_si) AS name_si, bsi.quantity
         FROM booking_set_items AS bsi JOIN booking_sets AS bs ON bs.id = bsi.booking_set_id
         JOIN items AS i ON i.id = bsi.item_id
         LEFT JOIN booking_items AS bi ON bi.id = (SELECT line.id FROM booking_items AS line
           WHERE line.item_id = bsi.item_id AND line.booking_id = bs.booking_id ORDER BY line.quantity > 0 DESC, line.id LIMIT 1)
         WHERE bs.booking_id = ? ORDER BY bsi.booking_set_id, bsi.sort_order`,
      ).all(bookingId));
      return toRecords(context.sql(
        `SELECT bs.id, bs.set_id, bs.name_en, bs.name_si, bs.quantity, bs.unit_price_cents, bs.catalogue_price_cents,
                bs.sort_order, bs.quantity * bs.unit_price_cents AS line_cents, s.price_cents AS current_price_cents,
                s.archived_at AS set_archived_at
         FROM booking_sets AS bs JOIN equipment_sets AS s ON s.id = bs.set_id
         WHERE bs.booking_id = ? ORDER BY bs.sort_order, bs.id`,
      ).all(bookingId)).map((set) => ({
        ...set,
        items: items.filter((item) => item.bookingSetId === set.id)
          .map(({ itemId, itemCode, nameEn, nameSi, quantity }) => ({ itemId, itemCode, nameEn, nameSi, quantity })),
      }));
    },

    /**
     * Sets have no trips of their own: the units live on the item lines. So a save writes
     * them again, in the same transaction as the item lines and their set_qty.
     */
    replaceSets(bookingId, sets) {
      context.sql('DELETE FROM booking_sets WHERE booking_id = ?').run(bookingId);
      const insertSet = context.sql(
        `INSERT INTO booking_sets (booking_id, set_id, name_en, name_si, quantity, unit_price_cents, catalogue_price_cents,
           sort_order)
         VALUES (:bookingId, :setId, :nameEn, :nameSi, :quantity, :unitPriceCents, :cataloguePriceCents, :sortOrder)`,
      );
      const insertItem = context.sql(
        'INSERT INTO booking_set_items (booking_set_id, item_id, quantity, sort_order) VALUES (?, ?, ?, ?)',
      );
      sets.forEach((set, setIndex) => {
        const bookingSetId = Number(insertSet.run({
          bookingId, setId: set.setId, nameEn: set.nameEn, nameSi: set.nameSi, quantity: set.quantity,
          unitPriceCents: set.unitPriceCents, cataloguePriceCents: set.cataloguePriceCents, sortOrder: setIndex,
        }).lastInsertRowid);
        set.items.forEach((item, itemIndex) => insertItem.run(bookingSetId, item.itemId, item.quantity, itemIndex));
      });
    },

    menus(bookingId) {
      const items = toRecords(context.sql(
        `SELECT mi.id, mi.booking_menu_id, mi.menu_item_id, mi.name_en, mi.name_si, mi.portions, mi.unit_price_cents,
                mi.unit_cost_cents, m.selling_price_cents AS current_price_cents, m.archived_at AS item_archived_at
         FROM booking_menu_items AS mi JOIN booking_menus AS bm ON bm.id = mi.booking_menu_id
         JOIN menu_items AS m ON m.id = mi.menu_item_id
         WHERE bm.booking_id = ? ORDER BY mi.sort_order, mi.id`,
      ).all(bookingId));
      return toRecords(context.sql(
        `SELECT id, name, servings, calculated_price_cents, agreed_price_cents, notes, servings * agreed_price_cents AS line_cents
         FROM booking_menus WHERE booking_id = ? ORDER BY sort_order, id`,
      ).all(bookingId)).map((menu) => ({ ...menu, items: items.filter((item) => item.bookingMenuId === menu.id) }));
    },

    /** Plates have no trips or other history, so a save simply writes them again. */
    replaceMenus(bookingId, menus) {
      context.sql('DELETE FROM booking_menus WHERE booking_id = ?').run(bookingId);
      const insertMenu = context.sql(
        `INSERT INTO booking_menus (booking_id, name, servings, calculated_price_cents, agreed_price_cents, notes, sort_order)
         VALUES (:bookingId, :name, :servings, :calculatedPriceCents, :agreedPriceCents, :notes, :sortOrder)`,
      );
      const insertItem = context.sql(
        `INSERT INTO booking_menu_items (booking_menu_id, menu_item_id, name_en, name_si, portions, unit_price_cents,
           unit_cost_cents, sort_order)
         VALUES (:menuId, :menuItemId, :nameEn, :nameSi, :portions, :unitPriceCents, :unitCostCents, :sortOrder)`,
      );
      menus.forEach((menu, menuIndex) => {
        const menuId = Number(insertMenu.run({
          bookingId, name: menu.name, servings: menu.servings, calculatedPriceCents: menu.calculatedPriceCents,
          agreedPriceCents: menu.agreedPriceCents, notes: menu.notes, sortOrder: menuIndex,
        }).lastInsertRowid);
        menu.items.forEach((item, itemIndex) => insertItem.run({
          menuId, menuItemId: item.menuItemId, nameEn: item.nameEn, nameSi: item.nameSi, portions: item.portions,
          unitPriceCents: item.unitPriceCents, unitCostCents: item.unitCostCents, sortOrder: itemIndex,
        }));
      });
    },

    extras: (bookingId) => toRecords(context.sql(
      'SELECT id, description, amount_cents FROM booking_extras WHERE booking_id = ? ORDER BY sort_order, id',
    ).all(bookingId)),

    replaceExtras(bookingId, extras) {
      context.sql('DELETE FROM booking_extras WHERE booking_id = ?').run(bookingId);
      const insert = context.sql(
        'INSERT INTO booking_extras (booking_id, description, amount_cents, sort_order) VALUES (?, ?, ?, ?)',
      );
      extras.forEach((extra, index) => insert.run(bookingId, extra.description, extra.amountCents, index));
    },
  };
}
