# Database Design

Date: 2026-12-08. Reader: TriVista Labs engineers who change the schema or the services.

**What this is for.** A map of the database: tables, the rules the database itself enforces, the two views that define balances and statuses, and what a new migration must do.

**Based on.** `src/main/database/migrations/0001_initial.sql`, `0002_operations_per_booking.sql`, `0003_invoices_by_related.sql`, `0004_equipment_sets.sql` and `0005_discount_percent.sql` (section 6), `src/main/database/migrator.js`, `connection.js` and `integrity.js`. The SQL is the truth. If this file and the SQL differ, the SQL is right. Rule IDs (`I-01`, `F-06`, `S-04` ...) are defined in `docs/ai/BUSINESS_INVARIANTS.md`. Why the rules sit in the database: `docs/architecture/decisions/0003-rules-in-the-database.md`. The balance formula: ADR 0004.

## 1. Design principles

| Principle | How it is done |
|---|---|
| Money is integer cents | Columns end in `_cents`. No floating point (F-01) |
| Business dates are text `YYYY-MM-DD` in Asia/Colombo; timestamps are UTC text | Columns end in `_date`, `_on` (dates) or `_at` (timestamps) (S-11) |
| Strict types | Every table is `STRICT` |
| Rules in the database | CHECK constraints, unique indexes and triggers refuse a bad write even if a service has a bug |
| Posted records are permanent | Triggers raise an error on UPDATE or DELETE of stock movements, trips, adjustments, payments, expenses, invoices, overrides, status history, cancellations and the activity log (F-06) |
| Corrections are new rows | A reversal or correcting trip points to the row it corrects (`reverses_id`, `corrects_trip_id`, `replaces_id`) |
| Snapshots, not links, for agreed content | Booking lines copy the name and price. Invoices keep a JSON snapshot and its SHA-256 (F-04, F-05) |
| Derived values are not stored | `owned_qty`, `out_qty`, `signed_cents` are generated columns. Balances and statuses are views |
| Version column for edits | `version` is checked on update, so an old form cannot overwrite a newer save |
| Same request twice gives one result | `processed_requests` (ADR 0009) |
| Connection settings | Set and verified for every connection in `connection.js`: foreign keys ON, WAL, `synchronous = FULL`, busy timeout 5000 ms, `trusted_schema` OFF, recursive triggers ON. The program refuses to run if one is wrong |

## 2. Entity diagrams

Four diagrams, one for each area. Only the main columns are shown. Full columns are in the SQL.

### 2.1 Equipment and stock

```mermaid
erDiagram
    categories ||--o{ items : "groups"
    items ||--o{ stock_movements : "changes only through"
    stock_movements }o--o| bookings : "may belong to"
    stock_movements }o--o| dispatch_trips : "may belong to"
    stock_movements }o--o| return_trips : "may belong to"
    stock_movements }o--o| item_losses : "may belong to"

    categories {
        INTEGER id PK
        TEXT name_en
        TEXT name_si
        TEXT archived_at
    }
    items {
        INTEGER id PK
        TEXT code UK
        INTEGER category_id FK
        INTEGER rental_price_cents
        INTEGER replacement_price_cents
        INTEGER low_stock_threshold
        INTEGER on_hand_qty
        INTEGER damaged_qty
        INTEGER out_qty
        INTEGER owned_qty "generated"
    }
    stock_movements {
        INTEGER id PK
        INTEGER item_id FK
        TEXT type
        INTEGER on_hand_delta
        INTEGER damaged_delta
        INTEGER out_delta
        TEXT moved_on
    }
```

### 2.2 Customers, bookings and food

```mermaid
erDiagram
    customers ||--o{ bookings : "places"
    bookings ||--o{ booking_items : "rents"
    bookings ||--o{ booking_menus : "serves"
    bookings ||--o{ booking_extras : "adds"
    bookings ||--o{ booking_status_history : "records"
    bookings ||--o{ booking_overrides : "accepts shortage by"
    bookings ||--o| booking_cancellations : "ends with"
    items ||--o{ booking_items : "is copied into"
    items ||--o{ booking_overrides : "is short in"
    booking_menus ||--o{ booking_menu_items : "contains"
    menu_items ||--o{ booking_menu_items : "is copied into"
    menu_categories ||--o{ menu_items : "groups"
    menu_templates ||--o{ menu_template_items : "contains"
    menu_items ||--o{ menu_template_items : "is listed in"

    customers {
        INTEGER id PK
        TEXT ref UK
        TEXT name
        TEXT phone
        TEXT phone_key "search key, not unique"
    }
    bookings {
        INTEGER id PK
        TEXT ref UK
        INTEGER customer_id FK
        TEXT status "draft confirmed completed cancelled"
        TEXT event_date
        TEXT dispatch_date
        TEXT rental_start
        TEXT rental_end
        TEXT return_date
        INTEGER contract_total_cents
        INTEGER revision
    }
    booking_items {
        INTEGER id PK
        INTEGER booking_id FK
        INTEGER item_id FK
        INTEGER quantity
        INTEGER unit_price_cents
        INTEGER dispatched_qty
        INTEGER returned_good_qty
        INTEGER returned_damaged_qty
        INTEGER lost_qty
    }
    booking_menus {
        INTEGER id PK
        INTEGER booking_id FK
        INTEGER servings
        INTEGER calculated_price_cents
        INTEGER agreed_price_cents
    }
    booking_menu_items {
        INTEGER id PK
        INTEGER booking_menu_id FK
        INTEGER menu_item_id FK
        INTEGER portions
        INTEGER unit_price_cents
        INTEGER unit_cost_cents "NULL means not set"
    }
    menu_items {
        INTEGER id PK
        TEXT code UK
        INTEGER selling_price_cents
        INTEGER cost_cents "NULL means not set"
    }
```

### 2.3 Trips and incidents

```mermaid
erDiagram
    bookings ||--o{ dispatch_trips : "sends"
    bookings ||--o{ return_trips : "collects"
    dispatch_trips ||--o{ dispatch_trip_items : "lists"
    return_trips ||--o{ return_trip_items : "lists"
    booking_items ||--o{ dispatch_trip_items : "is sent in"
    booking_items ||--o{ return_trip_items : "comes back in"
    dispatch_trips |o--o{ dispatch_trips : "is corrected by"
    return_trips |o--o{ return_trips : "is corrected by"
    booking_items ||--o{ item_losses : "has"
    return_trips |o--o{ item_losses : "found on"

    dispatch_trips {
        INTEGER id PK
        TEXT ref UK
        INTEGER booking_id FK
        TEXT trip_date
        INTEGER corrects_trip_id FK
    }
    dispatch_trip_items {
        INTEGER id PK
        INTEGER trip_id FK
        INTEGER booking_item_id FK
        INTEGER quantity "negative only in a correction"
    }
    return_trips {
        INTEGER id PK
        TEXT ref UK
        INTEGER booking_id FK
        INTEGER is_final_collection
        INTEGER corrects_trip_id FK
    }
    return_trip_items {
        INTEGER id PK
        INTEGER trip_id FK
        INTEGER booking_item_id FK
        INTEGER good_qty
        INTEGER damaged_qty
    }
    item_losses {
        INTEGER id PK
        TEXT ref UK
        INTEGER booking_item_id FK
        TEXT type "missing damaged lost"
        INTEGER quantity
        INTEGER recovered_qty
        INTEGER recovered_damaged_qty
        TEXT deadline_on
        TEXT charge_status
    }
```

### 2.4 Money and invoices

```mermaid
erDiagram
    bookings ||--o{ payments : "receives"
    payments |o--o| payments : "is reversed by"
    bookings ||--o{ booking_adjustments : "is adjusted by"
    item_losses |o--o{ booking_adjustments : "causes"
    bookings ||--o{ invoices : "is billed by"
    invoices ||--o{ invoice_lines : "has"
    invoices ||--o| invoice_adjustments : "may be voided by"
    invoices |o--o{ invoices : "supplements or replaces"
    booking_adjustments |o--o{ invoice_lines : "is shown as"
    expense_categories ||--o{ expenses : "groups"
    expenses |o--o| expenses : "is reversed by"

    payments {
        INTEGER id PK
        TEXT ref UK
        INTEGER booking_id FK
        TEXT type "payment refund payment_reversal refund_reversal"
        INTEGER amount_cents "always positive"
        TEXT method "cash bank_transfer cheque"
        INTEGER reverses_id FK
    }
    booking_adjustments {
        INTEGER id PK
        TEXT ref UK
        INTEGER booking_id FK
        TEXT type "replacement_charge cancellation_charge recovery_credit price_credit charge_credit"
        INTEGER amount_cents
        INTEGER loss_id FK
        INTEGER credits_id FK
    }
    invoices {
        INTEGER id PK
        INTEGER sequence UK
        TEXT number UK
        INTEGER booking_id FK
        TEXT kind "standard supplementary"
        INTEGER total_cents
        TEXT snapshot_json
        TEXT snapshot_sha256
    }
    invoice_lines {
        INTEGER id PK
        INTEGER invoice_id FK
        TEXT section
        INTEGER amount_cents
    }
    invoice_adjustments {
        INTEGER id PK
        INTEGER invoice_id FK
        TEXT type "void only"
        TEXT reason
    }
    expenses {
        INTEGER id PK
        TEXT ref UK
        TEXT type "expense reversal"
        INTEGER category_id FK
        INTEGER amount_cents
        INTEGER reverses_id FK
        INTEGER replaces_id FK
    }
    expense_categories {
        INTEGER id PK
        TEXT name UK
    }
```

Tables with no diagram, because they hold no business relations: `number_sequences`, `operators`, `business_settings`, `assets`, `processed_requests`, `activity_logs`, `backup_logs`, `notification_log`. The migration runner adds `schema_migrations` when it applies the first migration.

## 3. Tables by area

"Permanent" means a trigger refuses UPDATE and DELETE (F-06).

### 3.1 System

| Table | Purpose | Important columns and constraints | Triggers |
|---|---|---|---|
| `schema_migrations` | Which migrations ran | `version`, `name`, `checksum`, `applied_at`, `app_version`. Created by `migrator.js`, not by the SQL file | |
| `number_sequences` | Next number for each reference (`CUS-`, `BK-`, `OUT-`, `IN-`, `INC-`, `INV-`, `PAY-`, `REF-`, `ADJ-`, `EXP-`) | `last_value >= 0`, `padding` 1 to 9 | `number_sequences_never_go_back` (F-03) |
| `operators` | Staff names for audit, optional password hash | `name` unique ignoring case | |
| `business_settings` | Settings as JSON by key | `value_json` must be valid JSON | |
| `assets` | Logos, inside the database so one snapshot is a full backup | `hash` is the SHA-256 (64 characters), `mime` png or jpeg. Old logos stay | |
| `processed_requests` | First result of a request ID | `request_id` 8 to 64 characters | |
| `activity_logs` | Who did what, with before and after JSON | JSON checked | Permanent |
| `backup_logs` | Each backup attempt and where it went | `trigger_type` and `destination` limited lists, `status` success or failed | |
| `notification_log` | Alerts already shown | `key` primary key | |

### 3.2 Rental equipment

| Table | Purpose | Important columns and constraints | Triggers |
|---|---|---|---|
| `categories` | Equipment categories | At least one of `name_en`, `name_si`. `archived_at` | |
| `items` | Rental items | `code` unique ignoring case. `rental_price_cents >= 0`. `replacement_price_cents > 0` or NULL (PC-04). `low_stock_threshold` NULL means no warning (PC-05). `on_hand_qty`, `damaged_qty`, `out_qty` each `>= 0` (I-01). `owned_qty` is generated as their sum (I-02) | `items_start_empty`: a new item has no stock. `items_stock_needs_movement`: a quantity changes only together with a new `stock_movements` row |
| `stock_movements` | Every physical change | `type` limits which deltas may be non-zero, so units cannot appear or vanish (16 types, from `opening` to `recovery_damaged`) | `stock_movements_apply` updates the item. Permanent |
| `equipment_sets` | Sets the owner makes, with the owner's price (PC-32, ADR 0011, migration 0004) | `name_en` not empty and unique ignoring case, archived sets too. `price_cents >= 0`. `version`, `archived_at`. Archived, never deleted | |
| `equipment_set_items` | The units of each item in one set | Primary key (`set_id`, `item_id`), so each item once. `quantity > 0`. Rewritten when the set is saved; bookings keep their own copy | |

### 3.3 Food

| Table | Purpose | Important columns and constraints |
|---|---|---|
| `menu_categories` | Food categories | Same shape as `categories` |
| `menu_items` | Food items | `selling_price_cents >= 0`. `cost_cents` NULL means "not set", different from 0 (PC-08) |
| `menu_templates`, `menu_template_items` | Saved plates. Copied into a booking, never linked | `servings > 0`, `portions > 0`. `agreed_price_cents` optional (PC-07) |

### 3.4 Customers and bookings

| Table | Purpose | Important columns and constraints | Triggers |
|---|---|---|---|
| `customers` | Customer records | `ref` unique. `name`, `phone` not empty. Phone is not unique on purpose; `phone_key` is a search key | |
| `bookings` | One order: catering, rental or both | `status` draft, confirmed, completed or cancelled. The four rental dates are all set or all empty, and `dispatch_date <= rental_start <= rental_end <= return_date` (PC-20). `discount_cents > 0` needs a reason (PC-27: the client asked for discounts on 2026-12-10, and on 2026-12-11 for a percentage as well as an amount). `discount_cents` is the one amount that counts. `discount_bp` (migration 0005, NULL or 1 to 10000): the percentage in basis points (1000 = 10%) when staff typed one, so the service can work the amount out again while the booking is a draft; NULL for an amount in rupees or no discount. Nothing derived (totals, views, invoices) reads it. `contract_total_cents` must equal catering + rental + transport + extras - discount. `revision` rises when agreed content changes, so an issued invoice can be seen as outdated | `bookings_never_deleted`. `bookings_status_transitions`: draft to confirmed or cancelled; confirmed to completed or cancelled; completed back to confirmed. Cancelled is final |
| `booking_items` | Equipment lines, with name and price copied (F-05). One line per item | `dispatched_qty <= quantity` (I-07). `returned_good + returned_damaged + lost <= dispatched` (I-08). `out_qty` generated. These counters move only through trip and loss triggers. `set_qty` (migration 0004, `0 <= set_qty <= quantity`): how many of the line's units come from sets. `quantity` is every unit; the line charges `(quantity - set_qty) x unit_price_cents` | |
| `booking_sets`, `booking_set_items` | The booking's own copy of each set (F-05, ADR 0011, migration 0004): name, number of sets, agreed price per set, catalogue price when added, and the units of each item in one set | Each set once per booking. `quantity > 0`, prices `>= 0`. Rewritten with the item lines in the same transaction. `integrity.js` checks that each item's `set_qty` equals sets x units in one set, and that `rental_total_cents` equals the item lines plus the set lines | |
| `booking_menus`, `booking_menu_items` | Plates and their food items, with price and cost copied | `calculated_price_cents` is the sum, `agreed_price_cents` is what was agreed (PC-07). `unit_cost_cents` NULL means not set | |
| `booking_extras` | Typed extra charges | `amount_cents > 0` | |
| `booking_status_history` | Each status change | | Permanent |
| `booking_overrides` | One row for each short item that was accepted (I-06) | Reason and operator not empty. Requested, available, short quantities and the peak date | Permanent |
| `booking_cancellations` | One row per cancelled booking | `preparation_state`, `charge_cents >= 0`, `payment_decision` none, refunded, refund_later or kept (Q21, PC-14, PC-31). A charge above 0 is allowed once equipment was sent or preparation started, and the service decides, not the table | Permanent |

### 3.5 Trips and incidents

| Table | Purpose | Important columns and constraints | Triggers |
|---|---|---|---|
| `dispatch_trips`, `dispatch_trip_items` | Equipment sent out | `corrects_trip_id` links a correcting trip, which needs a reason. `UNIQUE (trip_id, booking_item_id)`. Quantity is non-zero | `dispatch_trips_need_confirmed_booking` (only a confirmed booking sends units). `dispatch_trip_items_negative_only_in_corrections`. `dispatch_trip_items_apply` adds to `booking_items.dispatched_qty`. Permanent |
| `return_trips`, `return_trip_items` | Equipment collected | `is_final_collection` is the staff's statement (PC-21). Good and damaged quantities | Same pattern, `return_trip_items_apply` |
| `item_losses` | One incident: missing, damaged or lost | `type` limits the columns that may be used. `deadline_on` required for missing (Q13). `charge_status` not_applicable, pending, charged or waived. A waiver needs a reason. A charge needs a replacement price. `found_qty + confirmed_lost_qty <= quantity` and similar limits. `recovered_damaged_qty <= recovered_qty`: lost units found broken stay charged (Q14, PC-22) | `item_losses_count_lost` adds lost units to the line. `item_losses_facts_are_fixed` refuses edits to type, quantity and date. `item_losses_never_deleted` |

### 3.6 Money

| Table | Purpose | Important columns and constraints | Triggers and indexes |
|---|---|---|---|
| `booking_adjustments` | Charges and credits beside the agreed price | `amount_cents = quantity * unit_cents`. Replacement charge and recovery credit must have a `loss_id`; a charge credit carries the `loss_id` of its charge, if any. A recovery credit or charge credit names the one charge it takes back in `credits_id`. Credits and cancellation charges need a reason | Unique index: one replacement charge for each incident (F-11). Unique index: one cancellation charge for each booking. `booking_adjustments_credit_fits`: a credit takes back a charge of the same booking (a recovery credit only a replacement charge, a charge credit either kind), and all credits of one charge never exceed it. Permanent |
| `payments` | Payments, refunds and their reversals | `amount_cents > 0` (F-07). `signed_cents` generated. Method cash, bank_transfer or cheque (Q22). Everything except a plain payment needs a reason. `reverses_id` unique, so an entry is reversed once | `payments_reversal_matches`: a reversal must match the original's booking, amount, method and type. Permanent |
| `expense_categories` | Expense categories | `name` unique ignoring case | |
| `expenses` | Expenses and reversals. No booking column (Q24) | `type` expense or reversal. `reverses_id` unique. `replaces_id` unique (an expense is corrected once) | `expenses_reversal_matches`. Permanent |
| `invoices` | Issued invoices | `sequence` and `number` unique (F-03). `kind` standard or supplementary, and a supplementary one needs `related_invoice_id`. `snapshot_json` valid JSON and `snapshot_sha256` 64 characters | Permanent |
| `invoice_lines` | Lines of the snapshot, for queries | Sections limited. Discounts and credits are negative, all others not (PC-27) | Permanent |
| `invoice_adjustments` | A void with its reason. Only the type `void` exists | `UNIQUE (invoice_id, type)` | Permanent |

## 4. Views

Services and reports read these and nothing else computes a balance or a status (F-08, ADR 0004).

### `v_booking_balances`

One row per booking. Formula, as in the SQL comment:

```text
charges      = agreed price + replacement charges + cancellation charge
credits      = recovery credits + charge credits + price credits
net received = payments - payment reversals - refunds + refund reversals
outstanding  = charges - credits - net received      (negative = customer credit)
```

For a draft or a cancelled booking the agreed price and price credits stop counting. Charges after confirming and the credits that take them back stay. Columns: `price_cents`, `replacement_cents`, `cancellation_cents`, `charges_cents`, `price_credit_cents` (counted price credits, never above the agreed price), `credits_cents`, `billable_cents`, `paid_cents`, `refunded_cents`, `received_cents`, `outstanding_cents`, and `payment_status`: `in_credit`, `part_paid`, `unpaid`, `paid` or `no_charge`.

### `v_booking_operations`

One row per booking. Nothing here is stored.

| Column | Values |
|---|---|
| `display_status` | The booking status, or `in_progress` when a confirmed booking has units sent or food preparation started |
| `catering_status` | `not_applicable`, `pending`, `preparing`, `served` |
| `rental_status` | `not_applicable`, `not_dispatched`, `partly_out`, `out`, `partly_returned`, `closed` |
| `invoice_status` | `not_issued`, `issued`, `outdated`, `void`. Outdated means the active standard invoice has an older `revision`, or the billed total differs from `billable_cents` |
| Quantities | `booked_qty`, `dispatched_qty`, `settled_qty`, `out_qty`, `remaining_qty` (only for a confirmed booking), `billed_cents` |

"Overdue" is not in the view because it needs today's date. Queries add `out_qty > 0 AND return_date < :today`.

Since migration 0002 each column is a subquery on the booking's own lines (`booking_items_by_booking`) or invoices (`invoices_by_booking`), and each status is worked out inside one aggregate over those rows. 0001 summed every booking in the file first, so even one booking cost a pass over all of them. The columns and values did not change: `tests/integration/migrations.test.js` compares the two views row by row. What this means for queries:

- Asking for one booking, or joining a page of bookings, reads only those bookings' rows.
- A query over every booking pays for each column it reads, every time it reads it. `SUM(o.out_qty)` written seven times reads the lines seven times. For such totals, select the figures once in a `MATERIALIZED` CTE and add them up from there (see `totalsOf` in `customers.repo.js`, `todayCounts` in `reports.repo.js` and `boardCounts` in `rentals.repo.js`; `migrations.test.js` compares the last two with the queries joined to the view).
- `out_qty` is a virtual column, so no index can cover it. Reading it always visits the line itself.

## 5. Indexes

The "serves" column is my reading of the index columns and the services. I did not run `EXPLAIN QUERY PLAN`.

| Index | Serves |
|---|---|
| `activity_logs_by_entity (entity_type, entity_id, id)` | History of one record |
| `activity_logs_by_time (created_at)` | Activity log by day |
| `backup_logs_by_destination (destination, status, finished_at)` | Last success and last failure for each destination |
| `items_by_category`, `menu_items_by_category` | Item and food lists by category |
| `stock_movements_by_item (item_id, id)` | Movement history of one item |
| `stock_movements_by_booking` (partial: booking not null) | Stock effects of one booking |
| `customers_by_phone (phone_key)`, `customers_by_name` | Customer search and duplicate warning |
| `bookings_by_customer` | Customer history |
| `bookings_by_event_date`, `bookings_by_status (status, event_date)` | Booking lists, calendar, upcoming work |
| `bookings_by_return (return_date)` (partial) | Due and overdue returns |
| `booking_items_by_booking`, `booking_items_by_item (item_id, booking_id)` | Booking detail. Availability by item |
| `booking_menus_by_booking`, `booking_menu_items_by_menu`, `booking_menu_items_by_item` | Plates of a booking. Where a food item is used (delete or archive rule) |
| `booking_extras_by_booking`, `booking_status_history_by_booking`, `booking_overrides_by_booking` | Booking detail tabs |
| `dispatch_trips_by_booking`, `dispatch_trips_by_date`, `return_trips_by_booking`, `return_trips_by_date` | Trip lists and boards by day |
| `dispatch_trip_items_by_line`, `return_trip_items_by_line` | Trips of one equipment line |
| `item_losses_by_booking`, `item_losses_by_line`, `item_losses_by_item` | Incident lists |
| `booking_adjustments_by_booking`, `booking_adjustments_by_loss` (partial), `booking_adjustments_by_charge` (partial) | Balance view. Charge for an incident. Credits of one charge |
| `booking_adjustments_one_charge_per_loss`, `..._one_cancellation_charge` (unique, partial) | Constraints F-11 and one cancellation charge |
| `payments_by_booking`, `payments_by_date (entry_date, id)` | Balance view. Income ledger and cash book by date |
| `expenses_by_date (entry_date, id)`, `expenses_by_category (category_id, entry_date)` | Expense ledger and monthly category totals |
| `expenses_by_replaced` (unique, partial) | One correction for each expense |
| `invoices_by_booking`, `invoices_by_date` | Invoices of a booking. Invoice list |
| `invoices_by_related (related_invoice_id)` (partial: related invoice not null, migration 0003) | The invoice that replaced an invoice (`replaced_by_number` in the invoice list, the invoice detail and a booking's invoices). Only revisions and supplementary invoices have a row. `migrations.test.js` checks with `EXPLAIN QUERY PLAN` that the invoice list uses it |
| `invoice_lines_by_invoice`, `invoice_lines_by_adjustment` (partial) | Lines of an invoice. Which invoice shows a charge |

## 6. Migration rules

| Version | File | What it does |
|---|---|---|
| 1 | `0001_initial.sql` | Every table, index, trigger and both views |
| 2 | `0002_operations_per_booking.sql` | Replaces `v_booking_operations` with the same view read one booking at a time (section 4). No table, index, trigger or row changes |
| 3 | `0003_invoices_by_related.sql` | Adds the partial index `invoices_by_related` (section 5). No table, view, trigger or row changes |
| 4 | `0004_equipment_sets.sql` | Equipment sets (ADR 0011, PC-32): adds `equipment_sets`, `equipment_set_items`, `booking_sets`, `booking_set_items` and the column `booking_items.set_qty` (0 for every existing line, so every existing total holds). No existing row changes. The integrity checks that read the new objects apply from version 4 (`since` in `integrity.js`), so a version 1 to 3 backup is checked with the checks of its own version. `migrations.test.js` upgrades files made at versions 1, 2 and 3 |
| 5 | `0005_discount_percent.sql` | Percentage discounts (PC-27): adds the nullable column `bookings.discount_bp` with `CHECK (discount_bp IS NULL OR discount_bp BETWEEN 1 AND 10000)`. Every existing booking gets NULL, so every existing discount stays an amount and no amount or total changes. No reconciliation check reads it. `migrations.test.js` upgrades files made at versions 1 to 4 and checks that every booking column is unchanged and `discount_bp` is NULL |

How `migrator.js` works:

1. Files are in `src/main/database/migrations/` and named `NNNN_name.sql` (four digits, lowercase letters, digits and underscores). Numbers start at 0001 and have no gaps. A gap or duplicate stops the program.
2. Each applied migration is stored with a SHA-256 of its text (line endings normalized). If a stored checksum differs from the file, the program refuses to start with `MIGRATION_CHANGED` and changes nothing.
3. A database with a higher version than the program knows is refused with `DATABASE_NEWER`.
4. Each migration runs in one immediate transaction together with its `schema_migrations` row, then `foreign_key_check` runs. Any failure rolls the whole migration back.
5. The caller makes a verified backup before migrating (`backupBeforeMigration`, S-04). If that backup fails, no migration runs. Tests: `tests/integration/app-startup.test.js` ("upgrade (S-04)" group) and `restore.test.js` ("RS-04: an older backup is migrated, with the same totals").
6. A migration that changes the key totals (`keyFigures` in `integrity.js`) is treated as failed (test: "a failing step, or a step that changes the totals, changes nothing").

## 7. What a new migration must do

1. Add the next numbered file. Never edit `0001_initial.sql` or any applied migration. Fix mistakes with a new one.
2. Keep every client record. Prefer adding columns and tables. A table rebuild must copy all rows and then pass `foreign_key_check`. SQLite cannot change `PRAGMA foreign_keys` inside a transaction, so design a rebuild without it.
3. Keep the conventions: `STRICT`, integer cents, `_date` and `_at` suffixes, `CHECK` for each rule, a `version` column for editable records.
4. Keep permanent records permanent: a new money or history table gets the same no-update and no-delete triggers.
5. Reuse the views for balances and statuses. If the formula must change, that is a change to invariant F-08 and needs the project owner first.
6. If it adds a table of business records, add it to `keyFigures` and `checkReconciliation` in `integrity.js`, so backups and restores compare it.
7. Add a test: old schema with data migrated forward with equal totals (see `restore.test.js` RS-04), and a failing step that leaves the old database intact. `migrations.test.js` shows the real path for every older version: records made by a program that knows only the migrations up to that version, upgraded at start after the backup, and that backup restored. Tests that mean "the current version" use `latestVersion()`, not a number.
8. Update this file, `docs/SYSTEM_ARCHITECTURE.md` if the contract changes, and `docs/PROJECT_STATUS.md`.
9. Check that a backup made before the migration can still be restored and migrated. `backup_logs` records the schema version of each backup, and `restore.test.js` has the cases ("versions" group).

## 8. Differences from the master prompt's table list

All 25 tables named in section 26 of the master prompt exist (`schema_migrations` is created by the runner). The schema adds: `number_sequences`, `operators`, `assets`, `processed_requests`, `notification_log`, `menu_templates`, `menu_template_items`, `booking_menus`, `booking_menu_items`, `booking_extras`, `booking_cancellations` and `booking_adjustments`. The master prompt's "In Progress" status is derived (`display_status`), not stored. `invoice_adjustments` only supports a void: revision and supplement are new invoices that point to the old one (ADR 0007).
