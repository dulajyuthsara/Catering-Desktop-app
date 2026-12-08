# Database Review and Migration Procedure

## Migration rules

- Migrations are numbered, forward-only and immutable once they have run on any client database. Fix a mistake with a new migration.
- Record the version in the database and store a checksum of each applied migration. A changed checksum stops startup.
- Each migration runs in one `IMMEDIATE` transaction together with its version update.
- Never drop a column or table that holds business data in the release that stops using it. Retire it first and remove it later with approval.
- Backfill explicitly. If a value is unknown, store `NULL` or a labelled "unknown", never an invented price or cost.

## Startup sequence

1. Resolve the data directory. If it lies inside a synced folder, stop and explain (S-06).
2. If an installation marker exists but the database file does not, **stop** and offer restore. Create a database only on a confirmed first run (S-07).
3. Open, set pragmas and read them back.
4. Run `PRAGMA quick_check`. On failure, do not write; offer restore and keep the damaged file.
5. Compare versions. Equal: continue. Database newer than the app: stop and ask for the newer app. Database older: migrate.
6. Before migrating, create and verify a backup. If that fails, do not migrate.
7. Migrate, then run `integrity_check`, `foreign_key_check` and the reconciliation queries below.
8. On failure the transaction rolls back. Keep the database at the old version, keep the backup, and show a clear message. Do not continue on a half-checked database.

## Rebuilding a table

SQLite cannot alter most constraints in place. `PRAGMA foreign_keys` has no effect inside a transaction, so the order matters:

1. `PRAGMA foreign_keys = OFF` (outside the transaction).
2. Begin the transaction and create the new table under a temporary name.
3. Copy rows with an explicit column list and compare counts and sums.
4. Drop the old table and rename the new one. Creating the new table first avoids rewriting references in other tables.
5. Recreate indexes, triggers and views.
6. `PRAGMA foreign_key_check`: any row means roll back.
7. Commit, then `PRAGMA foreign_keys = ON` and read it back.

## Reconciliation before and after

Capture these on the copy before migrating and compare them afterwards. Every difference needs an explanation.

- Row count of every business table.
- Sum of payments, refunds, reversals and expenses.
- Invoice count, total, and highest sequence number.
- For each item: `owned`, `on_hand`, `damaged`, `out`, and whether I-02 holds.
- Outstanding balance for each booking, calculated by the application's own function.

## Testing a migration

| Case | Expected |
|---|---|
| Empty database to latest | Same schema as a fresh install |
| Previous release with populated synthetic data | Reconciliation identical |
| Oldest supported release to latest | Reconciliation identical |
| Forced failure halfway | Old version intact and usable |
| Migration run twice | Second run does nothing |
| Pre-migration backup restored | Opens in the previous release |

## Review questions

1. Can two rows together represent something impossible in the business?
2. What happens if power fails between these statements?
3. Does any path update or delete a posted financial or stock record?
4. If a catalogue price changes tomorrow, does any old booking, invoice or report change?
5. Is a check separated from its write by anything other than an `IMMEDIATE` transaction?
6. Which query slows first with five years of bookings? Show its plan.
