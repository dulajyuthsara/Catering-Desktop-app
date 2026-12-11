-- Initial schema. Immutable once it has run on a client database: fix mistakes
-- with a new migration. Rule IDs refer to docs/ai/BUSINESS_INVARIANTS.md.
--
-- Conventions: money is INTEGER cents (*_cents), business dates are TEXT YYYY-MM-DD
-- in Asia/Colombo (*_date, *_on), timestamps are UTC ISO 8601 TEXT (*_at).

-- ---------------------------------------------------------------------------
-- System
-- ---------------------------------------------------------------------------

CREATE TABLE number_sequences (
  name       TEXT PRIMARY KEY,
  prefix     TEXT NOT NULL,
  padding    INTEGER NOT NULL CHECK (padding BETWEEN 1 AND 9),
  last_value INTEGER NOT NULL DEFAULT 0 CHECK (last_value >= 0)
) STRICT, WITHOUT ROWID;

-- F-03: a number that was given out is never given out again.
CREATE TRIGGER number_sequences_never_go_back
BEFORE UPDATE OF last_value ON number_sequences
WHEN NEW.last_value < OLD.last_value
BEGIN
  SELECT RAISE(ABORT, 'number sequences never go back');
END;

INSERT INTO number_sequences (name, prefix, padding) VALUES
  ('customer', 'CUS-', 4), ('booking', 'BK-', 4), ('dispatch', 'OUT-', 4), ('return', 'IN-', 4),
  ('loss', 'INC-', 4), ('invoice', 'INV-', 4), ('payment', 'PAY-', 4), ('refund', 'REF-', 4),
  ('adjustment', 'ADJ-', 4), ('expense', 'EXP-', 4);

CREATE TABLE operators (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (name <> ''),
  password_hash TEXT,
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
) STRICT;

CREATE TABLE business_settings (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL CHECK (json_valid(value_json)),
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
) STRICT, WITHOUT ROWID;

-- Logos live inside the database, so one snapshot is a complete backup. Old logos
-- stay because issued invoices refer to them by content hash (F-04).
CREATE TABLE assets (
  hash       TEXT PRIMARY KEY CHECK (length(hash) = 64),
  mime       TEXT NOT NULL CHECK (mime IN ('image/png', 'image/jpeg')),
  bytes      BLOB NOT NULL,
  created_at TEXT NOT NULL
) STRICT;

-- Same request twice returns the first result instead of a second record.
CREATE TABLE processed_requests (
  request_id   TEXT PRIMARY KEY CHECK (length(request_id) BETWEEN 8 AND 64),
  action       TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  result_json  TEXT NOT NULL,
  created_at   TEXT NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE activity_logs (
  id          INTEGER PRIMARY KEY,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   INTEGER,
  entity_ref  TEXT NOT NULL DEFAULT '',
  summary     TEXT NOT NULL,
  before_json TEXT CHECK (before_json IS NULL OR json_valid(before_json)),
  after_json  TEXT CHECK (after_json IS NULL OR json_valid(after_json)),
  reason      TEXT NOT NULL DEFAULT '',
  operator    TEXT NOT NULL,
  workstation TEXT NOT NULL,
  created_at  TEXT NOT NULL
) STRICT;
CREATE INDEX activity_logs_by_entity ON activity_logs (entity_type, entity_id, id);
CREATE INDEX activity_logs_by_time ON activity_logs (created_at);

CREATE TABLE backup_logs (
  id             INTEGER PRIMARY KEY,
  backup_name    TEXT NOT NULL,
  trigger_type   TEXT NOT NULL CHECK (trigger_type IN
                   ('manual', 'change', 'daily', 'startup', 'shutdown', 'pre_migration', 'pre_restore')),
  destination    TEXT NOT NULL CHECK (destination IN ('local', 'synced_folder', 'chosen_folder')),
  folder         TEXT NOT NULL,
  status         TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  error_code     TEXT NOT NULL DEFAULT '',
  message        TEXT NOT NULL DEFAULT '',
  size_bytes     INTEGER,
  sha256         TEXT NOT NULL DEFAULT '',
  app_version    TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  finished_at    TEXT NOT NULL
) STRICT;
CREATE INDEX backup_logs_by_destination ON backup_logs (destination, status, finished_at);

-- One row per alert already shown, so the same notification is not repeated.
CREATE TABLE notification_log (
  key        TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
) STRICT, WITHOUT ROWID;

-- ---------------------------------------------------------------------------
-- Rental equipment
-- ---------------------------------------------------------------------------

CREATE TABLE categories (
  id          INTEGER PRIMARY KEY,
  name_en     TEXT NOT NULL DEFAULT '',
  name_si     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  search_key  TEXT NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  CHECK (name_en <> '' OR name_si <> '')
) STRICT;

CREATE TABLE items (
  id                      INTEGER PRIMARY KEY,
  code                    TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (code <> ''),
  name_en                 TEXT NOT NULL DEFAULT '',
  name_si                 TEXT NOT NULL DEFAULT '',
  category_id             INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  description             TEXT NOT NULL DEFAULT '',
  rental_price_cents      INTEGER NOT NULL CHECK (rental_price_cents >= 0),
  -- PC-04: separate from the rental price and never derived from it.
  replacement_price_cents INTEGER CHECK (replacement_price_cents > 0),
  -- PC-05: blank means no warning.
  low_stock_threshold     INTEGER CHECK (low_stock_threshold >= 0),
  -- I-01. These three change only through stock_movements.
  on_hand_qty             INTEGER NOT NULL DEFAULT 0 CHECK (on_hand_qty >= 0),
  damaged_qty             INTEGER NOT NULL DEFAULT 0 CHECK (damaged_qty >= 0),
  out_qty                 INTEGER NOT NULL DEFAULT 0 CHECK (out_qty >= 0),
  -- I-02: owned is not stored separately, so it cannot disagree.
  owned_qty               INTEGER GENERATED ALWAYS AS (on_hand_qty + damaged_qty + out_qty) VIRTUAL,
  last_movement_id        INTEGER,
  search_key              TEXT NOT NULL,
  version                 INTEGER NOT NULL DEFAULT 1,
  archived_at             TEXT,
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL,
  CHECK (name_en <> '' OR name_si <> '')
) STRICT;
CREATE INDEX items_by_category ON items (category_id);

CREATE TABLE stock_movements (
  id               INTEGER PRIMARY KEY,
  item_id          INTEGER NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  type             TEXT NOT NULL,
  on_hand_delta    INTEGER NOT NULL DEFAULT 0,
  damaged_delta    INTEGER NOT NULL DEFAULT 0,
  out_delta        INTEGER NOT NULL DEFAULT 0,
  reason           TEXT NOT NULL DEFAULT '',
  moved_on         TEXT NOT NULL,
  booking_id       INTEGER REFERENCES bookings (id) ON DELETE RESTRICT,
  dispatch_trip_id INTEGER REFERENCES dispatch_trips (id) ON DELETE RESTRICT,
  return_trip_id   INTEGER REFERENCES return_trips (id) ON DELETE RESTRICT,
  loss_id          INTEGER REFERENCES item_losses (id) ON DELETE RESTRICT,
  operator         TEXT NOT NULL,
  created_at       TEXT NOT NULL,
  -- Each type may only move units in its own way, so units cannot appear or vanish.
  CHECK (CASE type
    WHEN 'opening'             THEN on_hand_delta > 0 AND damaged_delta = 0 AND out_delta = 0
    WHEN 'purchase'            THEN on_hand_delta > 0 AND damaged_delta = 0 AND out_delta = 0
    WHEN 'count_increase'      THEN on_hand_delta > 0 AND damaged_delta = 0 AND out_delta = 0
    WHEN 'count_decrease'      THEN on_hand_delta < 0 AND damaged_delta = 0 AND out_delta = 0
    WHEN 'disposal'            THEN on_hand_delta < 0 AND damaged_delta = 0 AND out_delta = 0
    WHEN 'damage_in_store'     THEN on_hand_delta < 0 AND damaged_delta = -on_hand_delta AND out_delta = 0
    WHEN 'repair'              THEN on_hand_delta > 0 AND damaged_delta = -on_hand_delta AND out_delta = 0
    WHEN 'write_off'           THEN on_hand_delta = 0 AND damaged_delta < 0 AND out_delta = 0
    WHEN 'dispatch'            THEN on_hand_delta < 0 AND damaged_delta = 0 AND out_delta = -on_hand_delta
    WHEN 'return_good'         THEN on_hand_delta > 0 AND damaged_delta = 0 AND out_delta = -on_hand_delta
    WHEN 'return_damaged'      THEN on_hand_delta = 0 AND damaged_delta > 0 AND out_delta = -damaged_delta
    WHEN 'dispatch_correction' THEN on_hand_delta <> 0 AND damaged_delta = 0 AND out_delta = -on_hand_delta
    WHEN 'return_correction'   THEN (on_hand_delta <> 0 OR damaged_delta <> 0)
                                    AND out_delta = -(on_hand_delta + damaged_delta)
    WHEN 'loss'                THEN on_hand_delta = 0 AND damaged_delta = 0 AND out_delta < 0
    WHEN 'recovery_good'       THEN on_hand_delta > 0 AND damaged_delta = 0 AND out_delta = 0
    WHEN 'recovery_damaged'    THEN on_hand_delta = 0 AND damaged_delta > 0 AND out_delta = 0
    ELSE 0 END)
) STRICT;
CREATE INDEX stock_movements_by_item ON stock_movements (item_id, id);
CREATE INDEX stock_movements_by_booking ON stock_movements (booking_id) WHERE booking_id IS NOT NULL;

-- I-02: a movement and its effect on the balance are one statement. If a balance
-- would go below zero, the CHECK on items rejects the movement itself.
CREATE TRIGGER stock_movements_apply AFTER INSERT ON stock_movements
BEGIN
  UPDATE items SET
    on_hand_qty = on_hand_qty + NEW.on_hand_delta,
    damaged_qty = damaged_qty + NEW.damaged_delta,
    out_qty = out_qty + NEW.out_delta,
    last_movement_id = NEW.id
  WHERE id = NEW.item_id;
END;

CREATE TRIGGER items_start_empty BEFORE INSERT ON items
WHEN NEW.on_hand_qty <> 0 OR NEW.damaged_qty <> 0 OR NEW.out_qty <> 0 OR NEW.last_movement_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'opening stock must be a stock movement');
END;

CREATE TRIGGER items_stock_needs_movement
BEFORE UPDATE OF on_hand_qty, damaged_qty, out_qty ON items
WHEN NOT EXISTS (
  SELECT 1 FROM stock_movements AS m
  WHERE m.id = NEW.last_movement_id AND m.id > IFNULL(OLD.last_movement_id, 0) AND m.item_id = NEW.id
    AND NEW.on_hand_qty = OLD.on_hand_qty + m.on_hand_delta
    AND NEW.damaged_qty = OLD.damaged_qty + m.damaged_delta
    AND NEW.out_qty = OLD.out_qty + m.out_delta
)
BEGIN
  SELECT RAISE(ABORT, 'stock quantities change only through stock movements');
END;

-- ---------------------------------------------------------------------------
-- Food
-- ---------------------------------------------------------------------------

CREATE TABLE menu_categories (
  id          INTEGER PRIMARY KEY,
  name_en     TEXT NOT NULL DEFAULT '',
  name_si     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  search_key  TEXT NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  CHECK (name_en <> '' OR name_si <> '')
) STRICT;

CREATE TABLE menu_items (
  id                  INTEGER PRIMARY KEY,
  code                TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (code <> ''),
  name_en             TEXT NOT NULL DEFAULT '',
  name_si             TEXT NOT NULL DEFAULT '',
  category_id         INTEGER NOT NULL REFERENCES menu_categories (id) ON DELETE RESTRICT,
  description         TEXT NOT NULL DEFAULT '',
  serving_unit        TEXT NOT NULL DEFAULT 'serving',
  selling_price_cents INTEGER NOT NULL CHECK (selling_price_cents >= 0),
  -- PC-08: NULL means "not set", which is different from a cost of zero.
  cost_cents          INTEGER CHECK (cost_cents >= 0),
  notes               TEXT NOT NULL DEFAULT '',
  search_key          TEXT NOT NULL,
  version             INTEGER NOT NULL DEFAULT 1,
  archived_at         TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  CHECK (name_en <> '' OR name_si <> '')
) STRICT;
CREATE INDEX menu_items_by_category ON menu_items (category_id);

-- Saved plates are copied into a booking and never linked to it.
CREATE TABLE menu_templates (
  id                 INTEGER PRIMARY KEY,
  name               TEXT NOT NULL CHECK (name <> ''),
  servings           INTEGER NOT NULL CHECK (servings > 0),
  agreed_price_cents INTEGER CHECK (agreed_price_cents >= 0),
  notes              TEXT NOT NULL DEFAULT '',
  version            INTEGER NOT NULL DEFAULT 1,
  archived_at        TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
) STRICT;

CREATE TABLE menu_template_items (
  template_id  INTEGER NOT NULL REFERENCES menu_templates (id) ON DELETE CASCADE,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items (id) ON DELETE RESTRICT,
  portions     INTEGER NOT NULL CHECK (portions > 0),
  sort_order   INTEGER NOT NULL,
  PRIMARY KEY (template_id, menu_item_id)
) STRICT, WITHOUT ROWID;

-- ---------------------------------------------------------------------------
-- Customers and bookings
-- ---------------------------------------------------------------------------

CREATE TABLE customers (
  id          INTEGER PRIMARY KEY,
  ref         TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL CHECK (name <> ''),
  phone       TEXT NOT NULL CHECK (phone <> ''),
  phone_alt   TEXT NOT NULL DEFAULT '',
  address     TEXT NOT NULL DEFAULT '',
  email       TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  search_key  TEXT NOT NULL,
  name_key    TEXT NOT NULL,
  -- Families and companies share numbers, so the phone is a search key and not unique.
  phone_key   TEXT NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
) STRICT;
CREATE INDEX customers_by_phone ON customers (phone_key);
CREATE INDEX customers_by_name ON customers (name COLLATE NOCASE);

CREATE TABLE bookings (
  id                     INTEGER PRIMARY KEY,
  ref                    TEXT NOT NULL UNIQUE,
  customer_id            INTEGER NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  status                 TEXT NOT NULL DEFAULT 'draft'
                           CHECK (status IN ('draft', 'confirmed', 'completed', 'cancelled')),
  event_name             TEXT NOT NULL CHECK (event_name <> ''),
  event_date             TEXT NOT NULL,
  required_time          TEXT,
  venue                  TEXT NOT NULL DEFAULT '',
  guest_count            INTEGER CHECK (guest_count > 0),
  transport_required     INTEGER NOT NULL DEFAULT 0 CHECK (transport_required IN (0, 1)),
  transport_note         TEXT NOT NULL DEFAULT '',
  instructions           TEXT NOT NULL DEFAULT '',
  catering_instructions  TEXT NOT NULL DEFAULT '',
  -- The agreed period, and the days equipment leaves and comes back. Equipment leaves
  -- on or before the first day and returns on or after the last, so units are occupied
  -- from dispatch_date to return_date, both included (PC-20).
  rental_start           TEXT,
  rental_end             TEXT,
  dispatch_date          TEXT,
  return_date            TEXT,
  -- Totals written by domain/pricing.js from the lines, in the same transaction.
  catering_total_cents   INTEGER NOT NULL DEFAULT 0 CHECK (catering_total_cents >= 0),
  rental_total_cents     INTEGER NOT NULL DEFAULT 0 CHECK (rental_total_cents >= 0),
  transport_charge_cents INTEGER NOT NULL DEFAULT 0 CHECK (transport_charge_cents >= 0),
  extras_total_cents     INTEGER NOT NULL DEFAULT 0 CHECK (extras_total_cents >= 0),
  discount_cents         INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  discount_reason        TEXT NOT NULL DEFAULT '',
  contract_total_cents   INTEGER NOT NULL DEFAULT 0 CHECK (contract_total_cents >= 0),
  -- Q21: the client's cut-off for cancelling without payment.
  ingredients_ordered_at TEXT,
  cooking_started_at     TEXT,
  served_at              TEXT,
  -- Goes up when a confirmed booking's agreed content changes, so an issued
  -- invoice that no longer matches can be recognised.
  revision               INTEGER NOT NULL DEFAULT 1,
  version                INTEGER NOT NULL DEFAULT 1,
  confirmed_at           TEXT,
  completed_at           TEXT,
  cancelled_at           TEXT,
  search_key             TEXT NOT NULL,
  created_by             TEXT NOT NULL,
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL,
  CHECK ((rental_start IS NULL) = (rental_end IS NULL)
     AND (rental_start IS NULL) = (dispatch_date IS NULL)
     AND (rental_start IS NULL) = (return_date IS NULL)),
  CHECK (dispatch_date <= rental_start AND rental_start <= rental_end AND rental_end <= return_date),
  CHECK (discount_cents = 0 OR discount_reason <> ''),
  CHECK (contract_total_cents = catering_total_cents + rental_total_cents
           + transport_charge_cents + extras_total_cents - discount_cents)
) STRICT;
CREATE INDEX bookings_by_customer ON bookings (customer_id);
CREATE INDEX bookings_by_event_date ON bookings (event_date);
CREATE INDEX bookings_by_status ON bookings (status, event_date);
CREATE INDEX bookings_by_return ON bookings (return_date) WHERE return_date IS NOT NULL;

CREATE TRIGGER bookings_never_deleted BEFORE DELETE ON bookings
BEGIN
  SELECT RAISE(ABORT, 'bookings are cancelled, not deleted');
END;

CREATE TRIGGER bookings_status_transitions BEFORE UPDATE OF status ON bookings
WHEN NEW.status <> OLD.status AND NOT (
     (OLD.status = 'draft'     AND NEW.status IN ('confirmed', 'cancelled'))
  OR (OLD.status = 'confirmed' AND NEW.status IN ('completed', 'cancelled'))
  OR (OLD.status = 'completed' AND NEW.status = 'confirmed'))
BEGIN
  SELECT RAISE(ABORT, 'booking status change is not allowed');
END;

-- Equipment lines. F-05: names and prices are copied when the line is added.
CREATE TABLE booking_items (
  id                      INTEGER PRIMARY KEY,
  booking_id              INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  item_id                 INTEGER NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  item_code               TEXT NOT NULL,
  name_en                 TEXT NOT NULL,
  name_si                 TEXT NOT NULL,
  -- Zero only when staff remove a line whose trips were corrected back to nothing.
  -- The line stays, because those trips still refer to it.
  quantity                INTEGER NOT NULL CHECK (quantity >= 0),
  unit_price_cents        INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  catalogue_price_cents   INTEGER NOT NULL CHECK (catalogue_price_cents >= 0),
  replacement_price_cents INTEGER CHECK (replacement_price_cents > 0),
  -- Moved only by the triggers on trip lines and confirmed losses.
  dispatched_qty          INTEGER NOT NULL DEFAULT 0 CHECK (dispatched_qty >= 0),
  returned_good_qty       INTEGER NOT NULL DEFAULT 0 CHECK (returned_good_qty >= 0),
  returned_damaged_qty    INTEGER NOT NULL DEFAULT 0 CHECK (returned_damaged_qty >= 0),
  lost_qty                INTEGER NOT NULL DEFAULT 0 CHECK (lost_qty >= 0),
  out_qty                 INTEGER GENERATED ALWAYS AS
                            (dispatched_qty - returned_good_qty - returned_damaged_qty - lost_qty) VIRTUAL,
  sort_order              INTEGER NOT NULL,
  -- I-07: never more out than booked.
  CHECK (dispatched_qty <= quantity),
  -- I-08: never more resolved than sent.
  CHECK (returned_good_qty + returned_damaged_qty + lost_qty <= dispatched_qty)
) STRICT;
CREATE INDEX booking_items_by_booking ON booking_items (booking_id);
CREATE INDEX booking_items_by_item ON booking_items (item_id, booking_id);

-- A food line is a plate: a name, a number of plates and the food items on it (Q7).
CREATE TABLE booking_menus (
  id                     INTEGER PRIMARY KEY,
  booking_id             INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  name                   TEXT NOT NULL CHECK (name <> ''),
  servings               INTEGER NOT NULL CHECK (servings > 0),
  -- Sum of the items, and the price agreed with the customer (PC-07).
  calculated_price_cents INTEGER NOT NULL CHECK (calculated_price_cents >= 0),
  agreed_price_cents     INTEGER NOT NULL CHECK (agreed_price_cents >= 0),
  notes                  TEXT NOT NULL DEFAULT '',
  sort_order             INTEGER NOT NULL
) STRICT;
CREATE INDEX booking_menus_by_booking ON booking_menus (booking_id);

CREATE TABLE booking_menu_items (
  id               INTEGER PRIMARY KEY,
  booking_menu_id  INTEGER NOT NULL REFERENCES booking_menus (id) ON DELETE CASCADE,
  menu_item_id     INTEGER NOT NULL REFERENCES menu_items (id) ON DELETE RESTRICT,
  name_en          TEXT NOT NULL,
  name_si          TEXT NOT NULL,
  portions         INTEGER NOT NULL CHECK (portions > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  unit_cost_cents  INTEGER CHECK (unit_cost_cents >= 0),
  sort_order       INTEGER NOT NULL
) STRICT;
CREATE INDEX booking_menu_items_by_menu ON booking_menu_items (booking_menu_id);
CREATE INDEX booking_menu_items_by_item ON booking_menu_items (menu_item_id);

CREATE TABLE booking_extras (
  id           INTEGER PRIMARY KEY,
  booking_id   INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  description  TEXT NOT NULL CHECK (description <> ''),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  sort_order   INTEGER NOT NULL
) STRICT;
CREATE INDEX booking_extras_by_booking ON booking_extras (booking_id);

CREATE TABLE booking_status_history (
  id          INTEGER PRIMARY KEY,
  booking_id  INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  from_status TEXT,
  to_status   TEXT NOT NULL,
  reason      TEXT NOT NULL DEFAULT '',
  operator    TEXT NOT NULL,
  created_at  TEXT NOT NULL
) STRICT;
CREATE INDEX booking_status_history_by_booking ON booking_status_history (booking_id);

-- I-06: an accepted shortage records who, when, why and the recalculated figures.
CREATE TABLE booking_overrides (
  id            INTEGER PRIMARY KEY,
  booking_id    INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  item_id       INTEGER NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  period_from   TEXT NOT NULL,
  period_to     TEXT NOT NULL,
  requested_qty INTEGER NOT NULL CHECK (requested_qty > 0),
  available_qty INTEGER NOT NULL,
  short_qty     INTEGER NOT NULL CHECK (short_qty > 0),
  peak_date     TEXT NOT NULL,
  reason        TEXT NOT NULL CHECK (reason <> ''),
  operator      TEXT NOT NULL CHECK (operator <> ''),
  created_at    TEXT NOT NULL
) STRICT;
CREATE INDEX booking_overrides_by_booking ON booking_overrides (booking_id);

CREATE TABLE booking_cancellations (
  booking_id         INTEGER PRIMARY KEY REFERENCES bookings (id) ON DELETE RESTRICT,
  cancelled_on       TEXT NOT NULL,
  reason             TEXT NOT NULL CHECK (reason <> ''),
  preparation_state  TEXT NOT NULL CHECK (preparation_state IN
                       ('not_applicable', 'not_started', 'ingredients_ordered', 'cooking_started', 'served')),
  received_cents     INTEGER NOT NULL,
  charge_cents       INTEGER NOT NULL CHECK (charge_cents >= 0),
  payment_decision   TEXT NOT NULL CHECK (payment_decision IN ('none', 'refunded', 'refund_later', 'kept')),
  notes              TEXT NOT NULL DEFAULT '',
  operator           TEXT NOT NULL,
  created_at         TEXT NOT NULL
) STRICT;

-- ---------------------------------------------------------------------------
-- Trips and losses
-- ---------------------------------------------------------------------------

CREATE TABLE dispatch_trips (
  id                 INTEGER PRIMARY KEY,
  ref                TEXT NOT NULL UNIQUE,
  booking_id         INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  trip_date          TEXT NOT NULL,
  trip_time          TEXT,
  responsible_person TEXT NOT NULL DEFAULT '',
  vehicle            TEXT NOT NULL DEFAULT '',
  notes              TEXT NOT NULL DEFAULT '',
  -- A wrong entry is fixed by a linked correcting trip (RL-06).
  corrects_trip_id   INTEGER REFERENCES dispatch_trips (id) ON DELETE RESTRICT,
  reason             TEXT NOT NULL DEFAULT '',
  operator           TEXT NOT NULL,
  created_at         TEXT NOT NULL,
  CHECK (corrects_trip_id IS NULL OR reason <> '')
) STRICT;
CREATE INDEX dispatch_trips_by_booking ON dispatch_trips (booking_id);
CREATE INDEX dispatch_trips_by_date ON dispatch_trips (trip_date);

CREATE TRIGGER dispatch_trips_need_confirmed_booking BEFORE INSERT ON dispatch_trips
WHEN NEW.corrects_trip_id IS NULL
 AND (SELECT status FROM bookings WHERE id = NEW.booking_id) IS NOT 'confirmed'
BEGIN
  SELECT RAISE(ABORT, 'equipment can be sent out only for a confirmed booking');
END;

CREATE TABLE dispatch_trip_items (
  id              INTEGER PRIMARY KEY,
  trip_id         INTEGER NOT NULL REFERENCES dispatch_trips (id) ON DELETE RESTRICT,
  booking_item_id INTEGER NOT NULL REFERENCES booking_items (id) ON DELETE RESTRICT,
  quantity        INTEGER NOT NULL CHECK (quantity <> 0),
  UNIQUE (trip_id, booking_item_id)
) STRICT;
CREATE INDEX dispatch_trip_items_by_line ON dispatch_trip_items (booking_item_id);

CREATE TRIGGER dispatch_trip_items_negative_only_in_corrections BEFORE INSERT ON dispatch_trip_items
WHEN NEW.quantity < 0 AND (SELECT corrects_trip_id FROM dispatch_trips WHERE id = NEW.trip_id) IS NULL
BEGIN
  SELECT RAISE(ABORT, 'trip quantities must be positive');
END;

CREATE TRIGGER dispatch_trip_items_apply AFTER INSERT ON dispatch_trip_items
BEGIN
  UPDATE booking_items SET dispatched_qty = dispatched_qty + NEW.quantity WHERE id = NEW.booking_item_id;
END;

CREATE TABLE return_trips (
  id                  INTEGER PRIMARY KEY,
  ref                 TEXT NOT NULL UNIQUE,
  booking_id          INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  trip_date           TEXT NOT NULL,
  trip_time           TEXT,
  -- Staff say whether everything should have come back on this trip (PC-21).
  is_final_collection INTEGER NOT NULL DEFAULT 0 CHECK (is_final_collection IN (0, 1)),
  responsible_person  TEXT NOT NULL DEFAULT '',
  vehicle             TEXT NOT NULL DEFAULT '',
  notes               TEXT NOT NULL DEFAULT '',
  corrects_trip_id    INTEGER REFERENCES return_trips (id) ON DELETE RESTRICT,
  reason              TEXT NOT NULL DEFAULT '',
  operator            TEXT NOT NULL,
  created_at          TEXT NOT NULL,
  CHECK (corrects_trip_id IS NULL OR reason <> '')
) STRICT;
CREATE INDEX return_trips_by_booking ON return_trips (booking_id);
CREATE INDEX return_trips_by_date ON return_trips (trip_date);

CREATE TABLE return_trip_items (
  id              INTEGER PRIMARY KEY,
  trip_id         INTEGER NOT NULL REFERENCES return_trips (id) ON DELETE RESTRICT,
  booking_item_id INTEGER NOT NULL REFERENCES booking_items (id) ON DELETE RESTRICT,
  good_qty        INTEGER NOT NULL DEFAULT 0,
  damaged_qty     INTEGER NOT NULL DEFAULT 0,
  CHECK (good_qty <> 0 OR damaged_qty <> 0),
  UNIQUE (trip_id, booking_item_id)
) STRICT;
CREATE INDEX return_trip_items_by_line ON return_trip_items (booking_item_id);

CREATE TRIGGER return_trip_items_negative_only_in_corrections BEFORE INSERT ON return_trip_items
WHEN (NEW.good_qty < 0 OR NEW.damaged_qty < 0)
 AND (SELECT corrects_trip_id FROM return_trips WHERE id = NEW.trip_id) IS NULL
BEGIN
  SELECT RAISE(ABORT, 'trip quantities must be positive');
END;

CREATE TRIGGER return_trip_items_apply AFTER INSERT ON return_trip_items
BEGIN
  UPDATE booking_items SET
    returned_good_qty = returned_good_qty + NEW.good_qty,
    returned_damaged_qty = returned_damaged_qty + NEW.damaged_qty
  WHERE id = NEW.booking_item_id;
END;

-- Missing units are a flag on part of what is out. Damaged and lost units are
-- settled quantities. A unit belongs to one of them at a time.
CREATE TABLE item_losses (
  id                      INTEGER PRIMARY KEY,
  ref                     TEXT NOT NULL UNIQUE,
  booking_id              INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  booking_item_id         INTEGER NOT NULL REFERENCES booking_items (id) ON DELETE RESTRICT,
  item_id                 INTEGER NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  type                    TEXT NOT NULL CHECK (type IN ('missing', 'damaged', 'lost')),
  quantity                INTEGER NOT NULL CHECK (quantity > 0),
  reported_on             TEXT NOT NULL,
  -- Q13: pay or return by the next day.
  deadline_on             TEXT,
  return_trip_id          INTEGER REFERENCES return_trips (id) ON DELETE RESTRICT,
  replacement_price_cents INTEGER CHECK (replacement_price_cents > 0),
  charge_status           TEXT NOT NULL CHECK (charge_status IN ('not_applicable', 'pending', 'charged', 'waived')),
  charge_reason           TEXT NOT NULL DEFAULT '',
  -- How missing units ended.
  found_qty               INTEGER NOT NULL DEFAULT 0 CHECK (found_qty >= 0),
  confirmed_lost_qty      INTEGER NOT NULL DEFAULT 0 CHECK (confirmed_lost_qty >= 0),
  -- Lost units that turned up later (I-11).
  recovered_qty           INTEGER NOT NULL DEFAULT 0 CHECK (recovered_qty >= 0),
  -- The part of recovered_qty that came back broken. Damage is charged in full (Q14), so
  -- those units stay charged and get no credit (PC-22).
  recovered_damaged_qty   INTEGER NOT NULL DEFAULT 0 CHECK (recovered_damaged_qty >= 0),
  -- What happened to damaged units (I-09).
  repaired_qty            INTEGER NOT NULL DEFAULT 0 CHECK (repaired_qty >= 0),
  written_off_qty         INTEGER NOT NULL DEFAULT 0 CHECK (written_off_qty >= 0),
  notes                   TEXT NOT NULL DEFAULT '',
  -- Set when the trip that created the record was corrected.
  voided_at               TEXT,
  version                 INTEGER NOT NULL DEFAULT 1,
  operator                TEXT NOT NULL,
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL,
  CHECK (type = 'missing' OR (found_qty = 0 AND confirmed_lost_qty = 0)),
  CHECK (type = 'lost' OR recovered_qty = 0),
  CHECK (type = 'damaged' OR (repaired_qty = 0 AND written_off_qty = 0)),
  CHECK (found_qty + confirmed_lost_qty <= quantity),
  CHECK (recovered_qty <= quantity),
  CHECK (recovered_damaged_qty <= recovered_qty),
  CHECK (repaired_qty + written_off_qty <= quantity),
  CHECK ((type = 'missing') = (charge_status = 'not_applicable')),
  CHECK (charge_status <> 'charged' OR replacement_price_cents IS NOT NULL),
  CHECK (charge_status <> 'waived' OR charge_reason <> ''),
  CHECK (type <> 'missing' OR deadline_on IS NOT NULL)
) STRICT;
CREATE INDEX item_losses_by_booking ON item_losses (booking_id);
CREATE INDEX item_losses_by_line ON item_losses (booking_item_id);
CREATE INDEX item_losses_by_item ON item_losses (item_id);

CREATE TRIGGER item_losses_count_lost AFTER INSERT ON item_losses
WHEN NEW.type = 'lost'
BEGIN
  UPDATE booking_items SET lost_qty = lost_qty + NEW.quantity WHERE id = NEW.booking_item_id;
END;

CREATE TRIGGER item_losses_facts_are_fixed
BEFORE UPDATE OF booking_id, booking_item_id, item_id, type, quantity, reported_on, operator, created_at ON item_losses
BEGIN
  SELECT RAISE(ABORT, 'the facts of an incident cannot be edited');
END;

CREATE TRIGGER item_losses_never_deleted BEFORE DELETE ON item_losses
BEGIN
  SELECT RAISE(ABORT, 'incidents are kept');
END;

-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------

-- Charges and credits added to a booking beside its agreed price.
CREATE TABLE booking_adjustments (
  id           INTEGER PRIMARY KEY,
  ref          TEXT NOT NULL UNIQUE,
  booking_id   INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  type         TEXT NOT NULL CHECK (type IN
                 ('replacement_charge', 'cancellation_charge', 'recovery_credit', 'price_credit', 'charge_credit')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  description  TEXT NOT NULL CHECK (description <> ''),
  -- Names copied for the bill, so Sinhala prints without reading the catalogue.
  name_si      TEXT NOT NULL DEFAULT '',
  quantity     INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_cents   INTEGER NOT NULL CHECK (unit_cents > 0),
  reason       TEXT NOT NULL DEFAULT '',
  loss_id      INTEGER REFERENCES item_losses (id) ON DELETE RESTRICT,
  -- The one charge that a recovery credit or a charge credit takes back, in part or in full.
  credits_id   INTEGER REFERENCES booking_adjustments (id) ON DELETE RESTRICT,
  entry_date   TEXT NOT NULL,
  operator     TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  CHECK (amount_cents = quantity * unit_cents),
  -- A charge credit carries the incident of its charge, if that charge has one.
  CHECK (type = 'charge_credit' OR (type IN ('replacement_charge', 'recovery_credit')) = (loss_id IS NOT NULL)),
  CHECK ((type IN ('recovery_credit', 'charge_credit')) = (credits_id IS NOT NULL)),
  CHECK (type = 'replacement_charge' OR reason <> '')
) STRICT;
CREATE INDEX booking_adjustments_by_booking ON booking_adjustments (booking_id);
CREATE INDEX booking_adjustments_by_loss ON booking_adjustments (loss_id) WHERE loss_id IS NOT NULL;
CREATE INDEX booking_adjustments_by_charge ON booking_adjustments (credits_id) WHERE credits_id IS NOT NULL;
-- F-11: one incident, at most one replacement charge.
CREATE UNIQUE INDEX booking_adjustments_one_charge_per_loss
  ON booking_adjustments (loss_id) WHERE type = 'replacement_charge';
CREATE UNIQUE INDEX booking_adjustments_one_cancellation_charge
  ON booking_adjustments (booking_id) WHERE type = 'cancellation_charge';

-- A credit takes back part of one charge of the same booking, and never more than is
-- left of it. A recovery credit belongs to the replacement charge of its own incident.
CREATE TRIGGER booking_adjustments_credit_fits BEFORE INSERT ON booking_adjustments
WHEN NEW.credits_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'a credit must take back part of a charge of the same booking')
  WHERE NOT EXISTS (
    SELECT 1 FROM booking_adjustments AS c
    WHERE c.id = NEW.credits_id AND c.booking_id = NEW.booking_id AND c.loss_id IS NEW.loss_id
      AND (c.type = 'replacement_charge' OR (c.type = 'cancellation_charge' AND NEW.type = 'charge_credit')));
  SELECT RAISE(ABORT, 'credits cannot be larger than the charge')
  WHERE NEW.amount_cents + (SELECT IFNULL(SUM(amount_cents), 0) FROM booking_adjustments WHERE credits_id = NEW.credits_id)
    > (SELECT amount_cents FROM booking_adjustments WHERE id = NEW.credits_id);
END;

CREATE TABLE payments (
  id              INTEGER PRIMARY KEY,
  ref             TEXT NOT NULL UNIQUE,
  booking_id      INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  type            TEXT NOT NULL CHECK (type IN ('payment', 'refund', 'payment_reversal', 'refund_reversal')),
  -- F-07: always positive. The type gives the direction.
  amount_cents    INTEGER NOT NULL CHECK (amount_cents > 0),
  signed_cents    INTEGER GENERATED ALWAYS AS
                    (CASE WHEN type IN ('payment', 'refund_reversal') THEN amount_cents ELSE -amount_cents END) VIRTUAL,
  entry_date      TEXT NOT NULL,
  method          TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'cheque')),
  reference       TEXT NOT NULL DEFAULT '',
  cheque_number   TEXT NOT NULL DEFAULT '',
  cheque_bank     TEXT NOT NULL DEFAULT '',
  notes           TEXT NOT NULL DEFAULT '',
  reason          TEXT NOT NULL DEFAULT '',
  reverses_id     INTEGER UNIQUE REFERENCES payments (id) ON DELETE RESTRICT,
  operator        TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  CHECK ((type IN ('payment_reversal', 'refund_reversal')) = (reverses_id IS NOT NULL)),
  CHECK (type = 'payment' OR reason <> '')
) STRICT;
CREATE INDEX payments_by_booking ON payments (booking_id);
CREATE INDEX payments_by_date ON payments (entry_date, id);

CREATE TRIGGER payments_reversal_matches BEFORE INSERT ON payments
WHEN NEW.reverses_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM payments AS original
  WHERE original.id = NEW.reverses_id
    AND original.booking_id = NEW.booking_id
    AND original.amount_cents = NEW.amount_cents
    AND original.method = NEW.method
    AND NEW.type = original.type || '_reversal'
)
BEGIN
  SELECT RAISE(ABORT, 'a reversal must match the entry it reverses');
END;

CREATE TABLE expense_categories (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (name <> ''),
  search_key  TEXT NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
) STRICT;

-- Q24: general business costs. There is deliberately no link to a booking.
CREATE TABLE expenses (
  id           INTEGER PRIMARY KEY,
  ref          TEXT NOT NULL UNIQUE,
  type         TEXT NOT NULL CHECK (type IN ('expense', 'reversal')),
  category_id  INTEGER NOT NULL REFERENCES expense_categories (id) ON DELETE RESTRICT,
  description  TEXT NOT NULL DEFAULT '',
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  signed_cents INTEGER GENERATED ALWAYS AS
                 (CASE WHEN type = 'expense' THEN amount_cents ELSE -amount_cents END) VIRTUAL,
  entry_date   TEXT NOT NULL,
  method       TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'cheque')),
  reference    TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  reason       TEXT NOT NULL DEFAULT '',
  reverses_id  INTEGER UNIQUE REFERENCES expenses (id) ON DELETE RESTRICT,
  replaces_id  INTEGER REFERENCES expenses (id) ON DELETE RESTRICT,
  operator     TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  CHECK ((type = 'reversal') = (reverses_id IS NOT NULL)),
  CHECK (type = 'expense' OR reason <> '')
) STRICT;
CREATE INDEX expenses_by_date ON expenses (entry_date, id);
CREATE INDEX expenses_by_category ON expenses (category_id, entry_date);
-- An expense is corrected once. A second mistake corrects the new entry.
CREATE UNIQUE INDEX expenses_by_replaced ON expenses (replaces_id) WHERE replaces_id IS NOT NULL;

CREATE TRIGGER expenses_reversal_matches BEFORE INSERT ON expenses
WHEN NEW.reverses_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM expenses AS original
  WHERE original.id = NEW.reverses_id AND original.type = 'expense'
    AND original.amount_cents = NEW.amount_cents
    AND original.category_id = NEW.category_id
    AND original.method = NEW.method
)
BEGIN
  SELECT RAISE(ABORT, 'a reversal must match the entry it reverses');
END;

-- F-03, F-04: numbered once at issue, and reproduced from its own snapshot.
CREATE TABLE invoices (
  id                 INTEGER PRIMARY KEY,
  sequence           INTEGER NOT NULL UNIQUE CHECK (sequence > 0),
  number             TEXT NOT NULL UNIQUE,
  booking_id         INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  kind               TEXT NOT NULL CHECK (kind IN ('standard', 'supplementary')),
  -- The invoice this one supplements or replaces.
  related_invoice_id INTEGER REFERENCES invoices (id) ON DELETE RESTRICT,
  booking_revision   INTEGER NOT NULL,
  issue_date         TEXT NOT NULL,
  total_cents        INTEGER NOT NULL CHECK (total_cents >= 0),
  snapshot_json      TEXT NOT NULL CHECK (json_valid(snapshot_json)),
  snapshot_sha256    TEXT NOT NULL CHECK (length(snapshot_sha256) = 64),
  template_version   INTEGER NOT NULL,
  operator           TEXT NOT NULL,
  issued_at          TEXT NOT NULL,
  CHECK (kind = 'standard' OR related_invoice_id IS NOT NULL)
) STRICT;
CREATE INDEX invoices_by_booking ON invoices (booking_id);
CREATE INDEX invoices_by_date ON invoices (issue_date);

CREATE TABLE invoice_lines (
  id             INTEGER PRIMARY KEY,
  invoice_id     INTEGER NOT NULL REFERENCES invoices (id) ON DELETE RESTRICT,
  section        TEXT NOT NULL CHECK (section IN
                   ('catering', 'rental', 'transport', 'extra', 'replacement', 'cancellation', 'discount', 'credit')),
  description    TEXT NOT NULL,
  description_si TEXT NOT NULL DEFAULT '',
  quantity       INTEGER NOT NULL,
  unit_cents     INTEGER NOT NULL,
  amount_cents   INTEGER NOT NULL,
  adjustment_id  INTEGER REFERENCES booking_adjustments (id) ON DELETE RESTRICT,
  sort_order     INTEGER NOT NULL,
  CHECK (CASE WHEN section IN ('discount', 'credit') THEN amount_cents < 0 ELSE amount_cents >= 0 END)
) STRICT;
CREATE INDEX invoice_lines_by_invoice ON invoice_lines (invoice_id);
CREATE INDEX invoice_lines_by_adjustment ON invoice_lines (adjustment_id) WHERE adjustment_id IS NOT NULL;

CREATE TABLE invoice_adjustments (
  id                     INTEGER PRIMARY KEY,
  invoice_id             INTEGER NOT NULL REFERENCES invoices (id) ON DELETE RESTRICT,
  type                   TEXT NOT NULL CHECK (type IN ('void')),
  reason                 TEXT NOT NULL CHECK (reason <> ''),
  operator               TEXT NOT NULL,
  created_at             TEXT NOT NULL,
  UNIQUE (invoice_id, type)
) STRICT;

-- ---------------------------------------------------------------------------
-- Posted records are never edited or deleted (F-06, S-03)
-- ---------------------------------------------------------------------------

CREATE TRIGGER stock_movements_no_update BEFORE UPDATE ON stock_movements
BEGIN SELECT RAISE(ABORT, 'stock movements are permanent'); END;
CREATE TRIGGER stock_movements_no_delete BEFORE DELETE ON stock_movements
BEGIN SELECT RAISE(ABORT, 'stock movements are permanent'); END;

CREATE TRIGGER dispatch_trips_no_update BEFORE UPDATE ON dispatch_trips
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;
CREATE TRIGGER dispatch_trips_no_delete BEFORE DELETE ON dispatch_trips
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;
CREATE TRIGGER dispatch_trip_items_no_update BEFORE UPDATE ON dispatch_trip_items
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;
CREATE TRIGGER dispatch_trip_items_no_delete BEFORE DELETE ON dispatch_trip_items
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;

CREATE TRIGGER return_trips_no_update BEFORE UPDATE ON return_trips
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;
CREATE TRIGGER return_trips_no_delete BEFORE DELETE ON return_trips
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;
CREATE TRIGGER return_trip_items_no_update BEFORE UPDATE ON return_trip_items
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;
CREATE TRIGGER return_trip_items_no_delete BEFORE DELETE ON return_trip_items
BEGIN SELECT RAISE(ABORT, 'trips are permanent'); END;

CREATE TRIGGER booking_adjustments_no_update BEFORE UPDATE ON booking_adjustments
BEGIN SELECT RAISE(ABORT, 'posted charges and credits are permanent'); END;
CREATE TRIGGER booking_adjustments_no_delete BEFORE DELETE ON booking_adjustments
BEGIN SELECT RAISE(ABORT, 'posted charges and credits are permanent'); END;

CREATE TRIGGER payments_no_update BEFORE UPDATE ON payments
BEGIN SELECT RAISE(ABORT, 'posted payments are permanent'); END;
CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments
BEGIN SELECT RAISE(ABORT, 'posted payments are permanent'); END;

CREATE TRIGGER expenses_no_update BEFORE UPDATE ON expenses
BEGIN SELECT RAISE(ABORT, 'posted expenses are permanent'); END;
CREATE TRIGGER expenses_no_delete BEFORE DELETE ON expenses
BEGIN SELECT RAISE(ABORT, 'posted expenses are permanent'); END;

CREATE TRIGGER invoices_no_update BEFORE UPDATE ON invoices
BEGIN SELECT RAISE(ABORT, 'issued invoices are permanent'); END;
CREATE TRIGGER invoices_no_delete BEFORE DELETE ON invoices
BEGIN SELECT RAISE(ABORT, 'issued invoices are permanent'); END;
CREATE TRIGGER invoice_lines_no_update BEFORE UPDATE ON invoice_lines
BEGIN SELECT RAISE(ABORT, 'issued invoices are permanent'); END;
CREATE TRIGGER invoice_lines_no_delete BEFORE DELETE ON invoice_lines
BEGIN SELECT RAISE(ABORT, 'issued invoices are permanent'); END;
CREATE TRIGGER invoice_adjustments_no_update BEFORE UPDATE ON invoice_adjustments
BEGIN SELECT RAISE(ABORT, 'issued invoices are permanent'); END;
CREATE TRIGGER invoice_adjustments_no_delete BEFORE DELETE ON invoice_adjustments
BEGIN SELECT RAISE(ABORT, 'issued invoices are permanent'); END;

CREATE TRIGGER booking_overrides_no_update BEFORE UPDATE ON booking_overrides
BEGIN SELECT RAISE(ABORT, 'override records are permanent'); END;
CREATE TRIGGER booking_overrides_no_delete BEFORE DELETE ON booking_overrides
BEGIN SELECT RAISE(ABORT, 'override records are permanent'); END;

CREATE TRIGGER booking_status_history_no_update BEFORE UPDATE ON booking_status_history
BEGIN SELECT RAISE(ABORT, 'status history is permanent'); END;
CREATE TRIGGER booking_status_history_no_delete BEFORE DELETE ON booking_status_history
BEGIN SELECT RAISE(ABORT, 'status history is permanent'); END;

CREATE TRIGGER booking_cancellations_no_update BEFORE UPDATE ON booking_cancellations
BEGIN SELECT RAISE(ABORT, 'cancellation records are permanent'); END;
CREATE TRIGGER booking_cancellations_no_delete BEFORE DELETE ON booking_cancellations
BEGIN SELECT RAISE(ABORT, 'cancellation records are permanent'); END;

CREATE TRIGGER activity_logs_no_update BEFORE UPDATE ON activity_logs
BEGIN SELECT RAISE(ABORT, 'the activity log is permanent'); END;
CREATE TRIGGER activity_logs_no_delete BEFORE DELETE ON activity_logs
BEGIN SELECT RAISE(ABORT, 'the activity log is permanent'); END;

-- ---------------------------------------------------------------------------
-- The single definitions of balance and derived status
-- ---------------------------------------------------------------------------

-- F-08. Every screen, invoice and report reads this view and nothing else computes
-- a balance.
--   charges      = agreed price + replacement charges + cancellation charge
--   credits      = credits against charges + price credits
--   net received = payments - payment reversals - refunds + refund reversals
--   outstanding  = charges - credits - net received
-- A draft or cancelled booking has no agreed price to pay, so credits given against
-- that price stop counting with it. Replacement and cancellation charges, and the
-- recovery and charge credits that take them back, remain.
CREATE VIEW v_booking_balances AS
WITH sums AS (
  SELECT
    b.id AS booking_id,
    b.customer_id,
    b.status IN ('confirmed', 'completed') AS price_counts,
    b.contract_total_cents,
    (SELECT IFNULL(SUM(a.amount_cents), 0) FROM booking_adjustments AS a
      WHERE a.booking_id = b.id AND a.type = 'replacement_charge') AS replacement_cents,
    (SELECT IFNULL(SUM(a.amount_cents), 0) FROM booking_adjustments AS a
      WHERE a.booking_id = b.id AND a.type = 'cancellation_charge') AS cancellation_cents,
    (SELECT IFNULL(SUM(a.amount_cents), 0) FROM booking_adjustments AS a
      WHERE a.booking_id = b.id AND a.type IN ('recovery_credit', 'charge_credit')) AS charge_credit_cents,
    (SELECT IFNULL(SUM(a.amount_cents), 0) FROM booking_adjustments AS a
      WHERE a.booking_id = b.id AND a.type = 'price_credit') AS price_credit_cents,
    (SELECT IFNULL(SUM(CASE p.type WHEN 'payment' THEN p.amount_cents
                                   WHEN 'payment_reversal' THEN -p.amount_cents ELSE 0 END), 0)
       FROM payments AS p WHERE p.booking_id = b.id) AS paid_cents,
    (SELECT IFNULL(SUM(CASE p.type WHEN 'refund' THEN p.amount_cents
                                   WHEN 'refund_reversal' THEN -p.amount_cents ELSE 0 END), 0)
       FROM payments AS p WHERE p.booking_id = b.id) AS refunded_cents
  FROM bookings AS b
), totals AS (
  SELECT
    booking_id, customer_id, replacement_cents, cancellation_cents, paid_cents, refunded_cents,
    iif(price_counts, contract_total_cents, 0) AS price_cents,
    iif(price_counts, contract_total_cents, 0) + replacement_cents + cancellation_cents AS charges_cents,
    iif(price_counts, price_credit_cents, 0) AS price_credit_cents,
    charge_credit_cents + iif(price_counts, price_credit_cents, 0) AS credits_cents,
    paid_cents - refunded_cents AS received_cents
  FROM sums
)
SELECT
  booking_id, customer_id, price_cents, replacement_cents, cancellation_cents,
  charges_cents, price_credit_cents, credits_cents,
  charges_cents - credits_cents AS billable_cents,
  paid_cents, refunded_cents, received_cents,
  charges_cents - credits_cents - received_cents AS outstanding_cents,
  CASE
    WHEN charges_cents - credits_cents - received_cents < 0 THEN 'in_credit'
    WHEN charges_cents - credits_cents - received_cents > 0 AND received_cents > 0 THEN 'part_paid'
    WHEN charges_cents - credits_cents - received_cents > 0 THEN 'unpaid'
    WHEN charges_cents - credits_cents > 0 THEN 'paid'
    ELSE 'no_charge'
  END AS payment_status
FROM totals;

-- Operational statuses, derived and never stored. "Overdue" needs today's date, so
-- queries add it: out_qty > 0 AND return_date < :today.
CREATE VIEW v_booking_operations AS
WITH lines AS (
  SELECT booking_id,
         SUM(quantity > 0) AS line_count,
         SUM(quantity) AS booked_qty,
         SUM(dispatched_qty) AS dispatched_qty,
         SUM(returned_good_qty + returned_damaged_qty + lost_qty) AS settled_qty,
         SUM(out_qty) AS out_qty
  FROM booking_items GROUP BY booking_id
), bills AS (
  SELECT i.booking_id,
         COUNT(*) AS invoice_count,
         SUM(a.id IS NULL) AS active_count,
         SUM(iif(a.id IS NULL, i.total_cents, 0)) AS billed_cents,
         MAX(iif(a.id IS NULL AND i.kind = 'standard', i.booking_revision, NULL)) AS billed_revision
  FROM invoices AS i
  LEFT JOIN invoice_adjustments AS a ON a.invoice_id = i.id AND a.type = 'void'
  GROUP BY i.booking_id
), facts AS (
  SELECT
    b.id AS booking_id, b.status, b.revision,
    b.ingredients_ordered_at, b.cooking_started_at, b.served_at,
    EXISTS (SELECT 1 FROM booking_menus AS m WHERE m.booking_id = b.id) AS has_catering,
    IFNULL(l.line_count, 0) AS line_count,
    IFNULL(l.booked_qty, 0) AS booked_qty,
    IFNULL(l.dispatched_qty, 0) AS dispatched_qty,
    IFNULL(l.settled_qty, 0) AS settled_qty,
    IFNULL(l.out_qty, 0) AS out_qty,
    -- Only a confirmed booking still has units to send (I-03, I-12).
    iif(b.status = 'confirmed', IFNULL(l.booked_qty - l.dispatched_qty, 0), 0) AS remaining_qty,
    IFNULL(i.invoice_count, 0) AS invoice_count,
    IFNULL(i.active_count, 0) AS active_invoice_count,
    IFNULL(i.billed_cents, 0) AS billed_cents,
    i.billed_revision
  FROM bookings AS b
  LEFT JOIN lines AS l ON l.booking_id = b.id
  LEFT JOIN bills AS i ON i.booking_id = b.id
)
SELECT
  f.booking_id, f.has_catering, f.line_count > 0 AS has_rental,
  f.booked_qty, f.dispatched_qty, f.settled_qty, f.out_qty, f.remaining_qty,
  f.active_invoice_count, f.billed_cents,
  CASE
    WHEN f.status = 'confirmed' AND (f.dispatched_qty > 0 OR f.ingredients_ordered_at IS NOT NULL
         OR f.cooking_started_at IS NOT NULL OR f.served_at IS NOT NULL) THEN 'in_progress'
    ELSE f.status
  END AS display_status,
  CASE
    WHEN NOT f.has_catering THEN 'not_applicable'
    WHEN f.served_at IS NOT NULL THEN 'served'
    WHEN f.ingredients_ordered_at IS NOT NULL OR f.cooking_started_at IS NOT NULL THEN 'preparing'
    ELSE 'pending'
  END AS catering_status,
  CASE
    WHEN f.line_count = 0 THEN 'not_applicable'
    WHEN f.dispatched_qty = 0 AND f.status <> 'cancelled' THEN 'not_dispatched'
    WHEN f.out_qty = 0 AND f.remaining_qty = 0 THEN 'closed'
    WHEN f.settled_qty > 0 THEN 'partly_returned'
    WHEN f.remaining_qty > 0 THEN 'partly_out'
    ELSE 'out'
  END AS rental_status,
  CASE
    WHEN f.invoice_count = 0 THEN 'not_issued'
    WHEN f.active_invoice_count = 0 THEN 'void'
    WHEN f.billed_revision IS NOT f.revision THEN 'outdated'
    WHEN f.billed_cents <> (SELECT billable_cents FROM v_booking_balances AS v WHERE v.booking_id = f.booking_id)
      THEN 'outdated'
    ELSE 'issued'
  END AS invoice_status
FROM facts AS f;
