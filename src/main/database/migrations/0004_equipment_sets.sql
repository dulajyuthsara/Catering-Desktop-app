-- Equipment sets with their own price (ADR 0011, PC-32). Immutable once it has run on a
-- client database: fix mistakes with a new migration.
--
-- Staff make their own sets ("Set 1: 10 chairs, 2 buffet tables, 1 buffet set") and
-- type a price for each. Stock stays per item: the units of a booked set are added to
-- that item's one line in booking_items, and booking_items.set_qty says how many of the
-- line's units came from sets. quantity stays the total, so availability (I-04), trips
-- and losses (I-07, I-08, F-11) do not change. Only the price does: an item line charges
-- (quantity - set_qty) units, and each set line charges quantity x its agreed price.
--
-- Three new tables and one new column. No existing row changes: set_qty is 0 for every
-- line, so every line still charges quantity x unit price and every booking total holds.

-- ---------------------------------------------------------------------------
-- The set catalogue. Archived, never deleted, once a booking has used it.
-- ---------------------------------------------------------------------------

CREATE TABLE equipment_sets (
  id          INTEGER PRIMARY KEY,
  name_en     TEXT NOT NULL CHECK (name_en <> ''),
  name_si     TEXT NOT NULL DEFAULT '',
  -- Typed by the owner. Usually not the sum of the items.
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  notes       TEXT NOT NULL DEFAULT '',
  search_key  TEXT NOT NULL DEFAULT '',
  version     INTEGER NOT NULL DEFAULT 1,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
) STRICT;
-- Two sets with one name would confuse staff, archived ones too.
CREATE UNIQUE INDEX equipment_sets_by_name ON equipment_sets (name_en COLLATE NOCASE);

-- The units of each item in one set. Each item once per set.
CREATE TABLE equipment_set_items (
  set_id     INTEGER NOT NULL REFERENCES equipment_sets (id) ON DELETE CASCADE,
  item_id    INTEGER NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  sort_order INTEGER NOT NULL,
  PRIMARY KEY (set_id, item_id)
) STRICT, WITHOUT ROWID;
-- Sets that use an item, and the reference check when an unused item is deleted.
CREATE INDEX equipment_set_items_by_item ON equipment_set_items (item_id);

-- ---------------------------------------------------------------------------
-- A booking's own copy of each set it uses (F-05)
-- ---------------------------------------------------------------------------

CREATE TABLE booking_sets (
  id                    INTEGER PRIMARY KEY,
  booking_id            INTEGER NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  set_id                INTEGER NOT NULL REFERENCES equipment_sets (id) ON DELETE RESTRICT,
  name_en               TEXT NOT NULL CHECK (name_en <> ''),
  name_si               TEXT NOT NULL,
  -- Number of sets booked.
  quantity              INTEGER NOT NULL CHECK (quantity > 0),
  -- The agreed price of one set, and the catalogue price when the set was added.
  unit_price_cents      INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  catalogue_price_cents INTEGER NOT NULL CHECK (catalogue_price_cents >= 0),
  sort_order            INTEGER NOT NULL,
  UNIQUE (booking_id, set_id)
) STRICT;
-- How many bookings used a set, and the reference check if a set is ever deleted.
CREATE INDEX booking_sets_by_set ON booking_sets (set_id);

-- The units of each item in ONE booked set, copied when the set was added. The units a
-- booking holds for an item through sets are SUM(booking_sets.quantity x quantity);
-- integrity.js checks that booking_items.set_qty equals it.
CREATE TABLE booking_set_items (
  booking_set_id INTEGER NOT NULL REFERENCES booking_sets (id) ON DELETE CASCADE,
  item_id        INTEGER NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  quantity       INTEGER NOT NULL CHECK (quantity > 0),
  sort_order     INTEGER NOT NULL,
  PRIMARY KEY (booking_set_id, item_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX booking_set_items_by_item ON booking_set_items (item_id);

-- ---------------------------------------------------------------------------
-- Item lines: how many of the line's units come from sets
-- ---------------------------------------------------------------------------

-- SQLite tests this CHECK against every existing row when the column is added. Every
-- existing line has quantity >= 0 and gets set_qty 0, so none can fail.
ALTER TABLE booking_items ADD COLUMN set_qty INTEGER NOT NULL DEFAULT 0
  CHECK (set_qty >= 0 AND set_qty <= quantity);
