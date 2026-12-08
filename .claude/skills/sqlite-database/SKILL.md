---
name: sqlite-database
description: Designs and reviews the SQLite schema, better-sqlite3 repositories, constraints, indexes, transactions, WAL settings and versioned migrations for this application. Use when changing tables, writing or tuning queries, setting transaction boundaries, planning a migration, or verifying database integrity.
---

# SQLite Database

## Purpose
Make invalid business states impossible to store, and make upgrades safe for real client data.

## When to use
Any schema, query, transaction, index, migration or integrity work.

## Scope and responsibilities
In: modelling, constraints, repositories, transactions, migrations, integrity checks.
Out: business formulas (domain skills) and snapshot scheduling (`backup-disaster-recovery`). `database-engineer` owns schema and migration files; others request changes.

## Relevant requirements
SR section 5 (transactions, no negative stock, unique invoice numbers, activity log) and SR section 6 (starting table list). Treat that list as a starting point: it lacks stock movements, override records, reversals and snapshots, which the invariants need.

## Required input
The invariants involved, the service contract that needs the data, the current schema and migrations, and expected volumes.

## Standards
**Connection.** On every open: `foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000`, `synchronous = FULL`, `trusted_schema = OFF`. Read the values back and fail if they differ. `FULL` is deliberate: in WAL mode, `NORMAL` can lose the last committed payment in a power cut.

**Types**
- Use `STRICT` tables. Money is `INTEGER` cents named `*_cents`. Quantities are `INTEGER`.
- Business dates are `TEXT` `YYYY-MM-DD`. Timestamps are UTC ISO 8601 `TEXT` named `*_at`.
- English and Sinhala names are separate columns (`name_en`, `name_si`).

**Constraints.** Put each rule at the strongest level that can express it:
- `NOT NULL`, `CHECK (amount_cents > 0)`, `CHECK (to_date >= from_date)`, `CHECK` lists for statuses and methods.
- `UNIQUE` on invoice sequence and number, on `request_id` for idempotent operations, and on the incident for active replacement charges.
- Foreign keys use `ON DELETE RESTRICT` for anything with history. Never cascade into financial or stock records.
- Stock balances, if stored, have `CHECK (... >= 0)` and change in the same transaction as their movement row.

**History.** Booking lines copy name, unit price, replacement price and unit cost at the time. Catalogue rows are archived with `archived_at`, not deleted, once referenced. Payments, refunds, expenses, invoices, movements and audit entries are append-only, with corrections linked through `reverses_id`.

**better-sqlite3**
- Use prepared statements with bound parameters. SQL lives only in repositories.
- Wrap writes that read first in `db.transaction(fn).immediate()`, so the check and the write cannot be separated.
- Transaction functions are synchronous. Never `await` inside one: it commits before the awaited work finishes.
- Check `changes` after updates that must affect exactly one row.

**Indexes.** Index foreign keys used in joins, booking lines by item and dates, payments and expenses by date, and names used for search. Confirm with `EXPLAIN QUERY PLAN` on realistic data. Do not add indexes on speculation.

## Business rules and invariants
I-01, I-02, I-07, I-08, F-01, F-03, F-05, F-06, F-07, F-11, S-03 to S-07. Never sync the live file through a cloud folder, and never create a new database when one is expected but missing or damaged.

## Workflow
1. List the states that must be impossible and choose a constraint for each.
2. Model tables, snapshot columns and reversal links. Review them with the owning domain specialist.
3. Write a forward-only, numbered migration.
4. Write the repository and its integrity tests, including rejected writes.
5. Follow `.claude/skills/sqlite-database/references/review-and-migration-procedure.md`.

## Edge cases
- Foreign keys are off by default on each connection, so a forgotten pragma silently disables them.
- `UNIQUE` allows many `NULL`s. Use partial unique indexes deliberately.
- Rebuilding a table to change a constraint has a fixed safe order; see the procedure.
- Integer sums stay exact well beyond this business's volumes, but division does not. Divide only for display.
- The database opened by a newer app version, then by an older one: refuse, do not guess.
- Disk full or a locked file: the transaction rolls back and the user is told the record was not saved.

## Security considerations
Bound parameters only. Extension loading stays disabled. Database files, copies and dumps never enter the public repository. Migrations log counts, not personal data.

## Testing requirements
Use a temporary file database for each test, because in-memory databases do not exercise WAL or file handling. Test that each constraint rejects bad data, that a failure in mid-transaction leaves nothing behind, and that each migration runs on an empty database and on a populated copy of the previous version.

## Verification checklist
- [ ] Pragmas are set and read back on every connection.
- [ ] Each touched invariant has a constraint or a transactional check, and a test.
- [ ] `PRAGMA integrity_check` returns `ok` and `PRAGMA foreign_key_check` returns no rows.
- [ ] Query plans are checked for lists, search and availability.
- [ ] Migration tested on populated data, with before and after totals equal.

## Definition of done
Constraints and migrations are tested, totals reconcile, and the database gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/sqlite-database/references/review-and-migration-procedure.md`
- `docs/ai/BUSINESS_INVARIANTS.md`, `docs/ai/ENGINEERING_STANDARDS.md`

## Expected output
Schema or migration changes with an invariant-to-constraint table, repository code, test evidence and query plans where relevant.
