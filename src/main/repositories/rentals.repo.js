import { likePattern } from '../../shared/text.js';
import { customerSearch } from './customers.repo.js';
import { buildOrder, listPage, toRecord, toRecords } from './query.js';

const BOARD_FROM = `bookings AS b
  JOIN customers AS cu ON cu.id = b.customer_id
  JOIN v_booking_operations AS o ON o.booking_id = b.id`;
const BOARD_COLUMNS = `b.id AS booking_id, b.ref, b.status, b.event_name, b.event_date, b.required_time, b.venue,
  b.dispatch_date, b.return_date, cu.id AS customer_id, cu.name AS customer_name, cu.phone AS customer_phone,
  cu.phone_alt AS customer_phone_alt, o.booked_qty, o.dispatched_qty, o.out_qty, o.remaining_qty, o.rental_status`;

/** "40 Plates, 6 Baskets", largest first, because staff read it out on the phone. */
const contents = (quantity) => `(SELECT json_group_array(json_object('nameEn', q.name_en, 'nameSi', q.name_si, 'quantity', q.n))
  FROM (SELECT bi.name_en, bi.name_si, ${quantity} AS n FROM booking_items AS bi
        WHERE bi.booking_id = b.id AND ${quantity} > 0 ORDER BY n DESC) AS q)`;

const LOSS_FROM = `item_losses AS l
  JOIN bookings AS b ON b.id = l.booking_id
  JOIN customers AS cu ON cu.id = b.customer_id
  JOIN booking_items AS bi ON bi.id = l.booking_item_id
  JOIN items AS i ON i.id = l.item_id`;
const LOSS_COLUMNS = `l.id, l.ref, l.type, l.quantity, l.reported_on, l.deadline_on, l.charge_status, l.charge_reason,
  l.found_qty, l.confirmed_lost_qty, l.recovered_qty, l.recovered_damaged_qty, l.repaired_qty, l.written_off_qty, l.notes, l.version, l.operator,
  l.created_at, l.booking_item_id, l.item_id, l.return_trip_id,
  CASE l.type WHEN 'missing' THEN l.quantity - l.found_qty - l.confirmed_lost_qty
              WHEN 'damaged' THEN l.quantity - l.repaired_qty - l.written_off_qty
              ELSE l.quantity - l.recovered_qty END AS open_qty,
  -- A charged incident keeps its own price. Until then the price on the booking applies,
  -- or the catalogue price when none was set at the time (PC-04).
  COALESCE(l.replacement_price_cents, bi.replacement_price_cents, i.replacement_price_cents) AS replacement_price_cents,
  bi.name_en, bi.name_si, bi.item_code, b.id AS booking_id, b.ref AS booking_ref, b.status AS booking_status,
  b.event_name, b.event_date, cu.id AS customer_id, cu.name AS customer_name, cu.phone AS customer_phone`;

const NEEDS_DECISION = `l.type <> 'missing' AND (l.charge_status = 'pending'
  OR (l.type = 'damaged' AND l.repaired_qty + l.written_off_qty < l.quantity))`;
const LOSS_VIEWS = {
  all: '1',
  missing: "l.type = 'missing' AND l.found_qty + l.confirmed_lost_qty < l.quantity",
  open: NEEDS_DECISION,
  settled: `NOT (${NEEDS_DECISION}) AND NOT (l.type = 'missing' AND l.found_qty + l.confirmed_lost_qty < l.quantity)`,
};

const withContents = (record) => ({ ...record, contents: JSON.parse(record.contents) });

export function createRentalRepository(context) {
  const trip = (kind) => (id) => toRecord(context.sql(
    `SELECT t.*, b.ref AS booking_ref, b.status AS booking_status FROM ${kind}_trips AS t
     JOIN bookings AS b ON b.id = t.booking_id WHERE t.id = ?`,
  ).get(id));

  /** Trips of one kind with their lines, oldest first. */
  function tripsOf(kind, bookingId, quantities) {
    const lines = toRecords(context.sql(
      `SELECT ti.trip_id, ti.booking_item_id, bi.item_id, bi.item_code, bi.name_en, bi.name_si, ${quantities}
       FROM ${kind}_trip_items AS ti JOIN booking_items AS bi ON bi.id = ti.booking_item_id
       WHERE bi.booking_id = ? ORDER BY bi.sort_order, ti.id`,
    ).all(bookingId));
    return toRecords(context.sql(
      `SELECT t.*, c.ref AS corrects_ref FROM ${kind}_trips AS t LEFT JOIN ${kind}_trips AS c ON c.id = t.corrects_trip_id
       WHERE t.booking_id = ? ORDER BY t.id`,
    ).all(bookingId)).map((record) => ({ ...record, lines: lines.filter((line) => line.tripId === record.id) }));
  }

  return {
    dispatchBoard: ({ view, until, search = '', ...filter }) => {
      const match = customerSearch(search);
      const page = listPage(context, {
        select: `${BOARD_COLUMNS}, ${contents('(bi.quantity - bi.dispatched_qty)')} AS contents,
          (SELECT COUNT(*) FROM booking_items AS bi JOIN items AS i ON i.id = bi.item_id
            WHERE bi.booking_id = b.id AND bi.quantity - bi.dispatched_qty > i.on_hand_qty) AS short_in_store`,
        from: BOARD_FROM,
        conditions: [
          [true, "b.status = 'confirmed' AND o.remaining_qty > 0"],
          [view !== 'all', 'b.dispatch_date <= :until', { until }],
          [search !== '', `b.search_key LIKE :bookingSearch ESCAPE '\\' OR ${match.sql}`,
            { bookingSearch: likePattern(search), ...match.params }],
        ],
        order: 'ORDER BY b.dispatch_date, b.required_time, b.id',
        filter,
      });
      return { ...page, rows: page.rows.map(withContents) };
    },

    returnBoard: ({ view, until, search = '', ...filter }) => {
      const match = customerSearch(search);
      const today = context.today();
      const page = listPage(context, {
        select: `${BOARD_COLUMNS}, ${contents('bi.out_qty')} AS contents, b.return_date < :today AS is_overdue,
          (SELECT IFNULL(SUM(l.quantity - l.found_qty - l.confirmed_lost_qty), 0) FROM item_losses AS l
            WHERE l.booking_id = b.id AND l.type = 'missing' AND l.voided_at IS NULL) AS missing_qty`,
        from: BOARD_FROM,
        params: { today },
        conditions: [
          // I-12: equipment of a cancelled booking stays in this list until it is back.
          [true, 'o.out_qty > 0'],
          [view === 'overdue', 'b.return_date < :today'],
          [view === 'today', 'b.return_date = :today'],
          [view === 'week', 'b.return_date BETWEEN :today AND :until', { until }],
          [search !== '', `b.search_key LIKE :bookingSearch ESCAPE '\\' OR ${match.sql}`,
            { bookingSearch: likePattern(search), ...match.params }],
        ],
        order: 'ORDER BY b.return_date, b.id',
        filter,
      });
      return { ...page, rows: page.rows.map((row) => ({ ...withContents(row), isOverdue: row.isOverdue === 1 })) };
    },

    // Every booking, so each figure of the view is read once into `o` and added up from there
    // (docs/DATABASE_DESIGN.md section 4). Joined to the view itself, each SUM would read the lines again.
    boardCounts: ({ until }) => toRecord(context.sql(
      `WITH o AS MATERIALIZED (SELECT booking_id, out_qty, remaining_qty FROM v_booking_operations)
       SELECT IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0 AND b.dispatch_date <= :today), 0) AS dispatch_today,
              IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0 AND b.dispatch_date <= :until), 0) AS dispatch_week,
              IFNULL(SUM(b.status = 'confirmed' AND o.remaining_qty > 0), 0) AS dispatch_all,
              IFNULL(SUM(o.out_qty > 0 AND b.return_date = :today), 0) AS return_today,
              IFNULL(SUM(o.out_qty > 0 AND b.return_date < :today), 0) AS return_overdue,
              IFNULL(SUM(o.out_qty > 0 AND b.return_date BETWEEN :today AND :until), 0) AS return_week,
              IFNULL(SUM(o.out_qty > 0), 0) AS return_all
       FROM bookings AS b JOIN o ON o.booking_id = b.id`,
    ).get({ today: context.today(), until })),

    findDispatch: trip('dispatch'),
    findReturn: trip('return'),

    dispatches: (bookingId) => tripsOf('dispatch', bookingId, 'ti.quantity'),
    returns: (bookingId) => tripsOf('return', bookingId, 'ti.good_qty, ti.damaged_qty').map((record) => ({
      ...record, isFinalCollection: record.isFinalCollection === 1,
    })),

    hasTrips: (bookingId) => context.sql(
      'SELECT EXISTS (SELECT 1 FROM dispatch_trips WHERE booking_id = ?) AS used',
    ).get(bookingId).used === 1,

    insertDispatch: (record) => Number(context.sql(
      `INSERT INTO dispatch_trips (ref, booking_id, trip_date, trip_time, responsible_person, vehicle, notes,
         corrects_trip_id, reason, operator, created_at)
       VALUES (:ref, :bookingId, :tripDate, :tripTime, :responsiblePerson, :vehicle, :notes, :correctsTripId, :reason,
         :operator, :now)`,
    ).run({ correctsTripId: null, reason: '', ...record }).lastInsertRowid),

    insertDispatchLine: ({ tripId, lineId, quantity }) => context.sql(
      'INSERT INTO dispatch_trip_items (trip_id, booking_item_id, quantity) VALUES (?, ?, ?)',
    ).run(tripId, lineId, quantity),

    insertReturn: (record) => Number(context.sql(
      `INSERT INTO return_trips (ref, booking_id, trip_date, trip_time, is_final_collection, responsible_person, vehicle,
         notes, corrects_trip_id, reason, operator, created_at)
       VALUES (:ref, :bookingId, :tripDate, :tripTime, :isFinalCollection, :responsiblePerson, :vehicle, :notes,
         :correctsTripId, :reason, :operator, :now)`,
    ).run({ correctsTripId: null, reason: '', isFinalCollection: 0, ...record }).lastInsertRowid),

    insertReturnLine: ({ tripId, lineId, goodQty, damagedQty }) => context.sql(
      'INSERT INTO return_trip_items (trip_id, booking_item_id, good_qty, damaged_qty) VALUES (?, ?, ?, ?)',
    ).run(tripId, lineId, goodQty, damagedQty),

    /** What a trip says now, including its corrections. */
    dispatchedOnTrip: (tripId) => new Map(context.sql(
      `SELECT ti.booking_item_id AS line, SUM(ti.quantity) AS quantity FROM dispatch_trip_items AS ti
       JOIN dispatch_trips AS t ON t.id = ti.trip_id WHERE t.id = :id OR t.corrects_trip_id = :id GROUP BY ti.booking_item_id`,
    ).all({ id: tripId }).map((row) => [row.line, row.quantity])),

    returnedOnTrip: (tripId) => new Map(context.sql(
      `SELECT ti.booking_item_id AS line, SUM(ti.good_qty) AS good, SUM(ti.damaged_qty) AS damaged FROM return_trip_items AS ti
       JOIN return_trips AS t ON t.id = ti.trip_id WHERE t.id = :id OR t.corrects_trip_id = :id GROUP BY ti.booking_item_id`,
    ).all({ id: tripId }).map((row) => [row.line, { goodQty: row.good, damagedQty: row.damaged }])),

    // --- Incidents ---------------------------------------------------------------

    findLoss: (id) => toRecord(context.sql(
      `SELECT ${LOSS_COLUMNS} FROM ${LOSS_FROM} WHERE l.id = ? AND l.voided_at IS NULL`,
    ).get(id)),

    lossesOf: (bookingId) => toRecords(context.sql(
      `SELECT ${LOSS_COLUMNS} FROM ${LOSS_FROM} WHERE l.booking_id = ? AND l.voided_at IS NULL ORDER BY l.id`,
    ).all(bookingId)),

    losses: ({ view = 'all', search = '', itemId, ...filter }) => {
      const match = customerSearch(search);
      return listPage(context, {
        select: LOSS_COLUMNS,
        from: LOSS_FROM,
        conditions: [
          [true, 'l.voided_at IS NULL'],
          [view !== 'all', LOSS_VIEWS[view]],
          [Boolean(itemId), 'l.item_id = :itemId', { itemId }],
          [search !== '', `b.search_key LIKE :bookingSearch ESCAPE '\\' OR i.search_key LIKE :bookingSearch ESCAPE '\\' OR ${match.sql}`,
            { bookingSearch: likePattern(search), ...match.params }],
        ],
        order: buildOrder({ customer: 'cu.name COLLATE NOCASE', reported: 'l.reported_on', deadline: 'l.deadline_on' }, filter,
          view === 'missing' ? 'l.deadline_on, l.id' : 'l.id DESC'),
        filter,
      });
    },

    lossCounts: () => toRecord(context.sql(
      `SELECT IFNULL(SUM(${LOSS_VIEWS.missing}), 0) AS missing, IFNULL(SUM(${LOSS_VIEWS.open}), 0) AS open,
              IFNULL(SUM(${LOSS_VIEWS.settled}), 0) AS settled
       FROM item_losses AS l WHERE l.voided_at IS NULL`,
    ).get()),

    insertLoss: (record) => Number(context.sql(
      `INSERT INTO item_losses (ref, booking_id, booking_item_id, item_id, type, quantity, reported_on, deadline_on,
         return_trip_id, replacement_price_cents, charge_status, notes, operator, created_at, updated_at)
       VALUES (:ref, :bookingId, :lineId, :itemId, :type, :quantity, :reportedOn, :deadlineOn, :returnTripId,
         :replacementPriceCents, :chargeStatus, :notes, :operator, :now, :now)`,
    ).run({ deadlineOn: null, returnTripId: null, notes: '', replacementPriceCents: null, ...record }).lastInsertRowid),

    addToLoss: ({
      id, now, foundQty = 0, confirmedLostQty = 0, recoveredQty = 0, recoveredDamagedQty = 0, repairedQty = 0, writtenOffQty = 0,
    }) => context.sql(
      `UPDATE item_losses SET found_qty = found_qty + :foundQty, confirmed_lost_qty = confirmed_lost_qty + :confirmedLostQty,
         recovered_qty = recovered_qty + :recoveredQty, recovered_damaged_qty = recovered_damaged_qty + :recoveredDamagedQty,
         repaired_qty = repaired_qty + :repairedQty, written_off_qty = written_off_qty + :writtenOffQty,
         version = version + 1, updated_at = :now WHERE id = :id`,
    ).run({ id, now, foundQty, confirmedLostQty, recoveredQty, recoveredDamagedQty, repairedQty, writtenOffQty }).changes,

    setCharge: (record) => context.sql(
      `UPDATE item_losses SET charge_status = :chargeStatus, charge_reason = :chargeReason,
         replacement_price_cents = :replacementPriceCents, version = version + 1, updated_at = :now WHERE id = :id`,
    ).run(record).changes,

    voidLoss: ({ id, now }) => context.sql(
      'UPDATE item_losses SET voided_at = ?, version = version + 1, updated_at = ? WHERE id = ?',
    ).run(now, now, id).changes,

    /** Missing units still open on a line, oldest first. */
    openMissing: (lineId) => toRecords(context.sql(
      `SELECT id, quantity - found_qty - confirmed_lost_qty AS open_qty FROM item_losses
       WHERE booking_item_id = ? AND type = 'missing' AND voided_at IS NULL AND found_qty + confirmed_lost_qty < quantity
       ORDER BY id`,
    ).all(lineId)),

    /** Damage of one item that is neither repaired nor written off, oldest first. */
    openDamage: (itemId) => toRecords(context.sql(
      `SELECT id, quantity - repaired_qty - written_off_qty AS open_qty FROM item_losses
       WHERE item_id = ? AND type = 'damaged' AND voided_at IS NULL AND repaired_qty + written_off_qty < quantity ORDER BY id`,
    ).all(itemId)),

    /** Damage recorded by a trip or by its corrections, for one line. */
    damageOnTrip: ({ tripId, lineId }) => toRecords(context.sql(
      `SELECT l.id, l.ref, l.quantity, l.charge_status, l.repaired_qty + l.written_off_qty AS resolved_qty
       FROM item_losses AS l JOIN return_trips AS t ON t.id = l.return_trip_id
       WHERE l.booking_item_id = :lineId AND l.type = 'damaged' AND l.voided_at IS NULL
         AND (t.id = :tripId OR t.corrects_trip_id = :tripId) ORDER BY l.id`,
    ).all({ tripId, lineId })),
  };
}
