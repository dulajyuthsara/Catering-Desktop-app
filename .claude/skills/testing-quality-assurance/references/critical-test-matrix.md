# Critical Test Matrix

Detailed numbers live with each domain skill. This matrix says what must be covered and where, so cases are not copied.

| Area | Invariants | Cases | Level |
|---|---|---|---|
| Availability | I-03, I-04, I-05, I-13 | AV-01 to AV-18, and the randomized comparison, in `.claude/skills/inventory-management/references/inventory-test-cases.md` | Unit, integration |
| Overrides and stock | I-01, I-02, I-06, I-07 | OV-01 to OV-06, ST-01 to ST-08, same file | Integration |
| Trips, loss, recovery | I-07 to I-12, F-11 | RL-01 to RL-06 in `.claude/skills/rental-operations/references/lifecycle-scenarios.md` | Integration, one end-to-end |
| Booking status | I-03, I-12, F-12 | Every allowed and refused transition in `.claude/skills/booking-management/references/status-model.md` | Integration |
| Plate pricing | F-01, F-05, F-10 | Worked example and edge cases in `.claude/skills/catering-menu-costing/SKILL.md` | Unit, integration |
| Balances and ledgers | F-01, F-06 to F-10 | FN-01 to FN-05 and reconciliation in `.claude/skills/financial-accounting/references/worked-examples.md` | Unit, integration |
| Invoices | F-03, F-04, F-13 | Table below | Integration, visual |
| Sinhala | S-01 | SI-01 to SI-12 in `.claude/skills/sinhala-localization/references/test-strings.md` | Integration, visual |
| Backup and restore | S-04 to S-09 | BK-01 to BK-09, RS-01 to RS-07 in `.claude/skills/backup-disaster-recovery/references/backup-restore-procedures.md` | Integration, manual |
| Migrations | S-04 | Table in `.claude/skills/sqlite-database/references/review-and-migration-procedure.md` | Integration |
| Security | S-02 | `.claude/skills/electron-security/references/security-review-checklist.md` | IPC contract, end-to-end |

## Invoice uniqueness

| ID | Case | Expected |
|---|---|---|
| IN-01 | Issue 3 invoices | INV-0001, INV-0002, INV-0003 |
| IN-02 | Same request ID submitted twice | One invoice |
| IN-03 | Failure before commit, then issue again | No gap and no duplicate |
| IN-04 | Crash after commit, before the PDF | Invoice exists and renders with the same number |
| IN-05 | Void INV-0002, issue another | INV-0004; INV-0002 still listed as void |
| IN-06 | Sequence at 9999 | INV-10000, sorted after INV-9999 |
| IN-07 | Restore an older backup | Next number is past the last one given out |
| IN-08 | Insert a duplicate number directly | Rejected by the database |
| IN-09 | Change item price, customer address and logo, then reprint | Identical to the original |

## Recovery from application failure

For confirm, dispatch, return, loss, payment, refund and invoice issue:

1. Force an error after each write inside the transaction. Reopen the database: no partial rows, reconciliation passes.
2. Kill the process during the operation. Restart: the operation is complete or absent.
3. Repeat the same request after the restart. No duplicate appears.

Killing the process does not simulate power loss. Say so in the report, and rely on the verified `synchronous = FULL` setting for that case.

## End-to-end journeys

1. Combined booking: draft, conflict, override, confirm, two dispatches, two returns with loss, supplementary charge, three payments, invoice, completion.
2. Catering-only with no advance, completed while unpaid, then paid.
3. Rental-only cancelled after partial dispatch, items returned later, advance refunded.
4. Month end: expenses, summary, ledger, Excel and PDF all agree.
5. Close and reopen at each main stage, with nothing lost.
6. Journey 1 with the network disabled.

## Evidence record

```text
Date and time:
Commit or working-tree state:
Environment: Windows build, Electron version, timezone
Command:
Result: passed / failed / skipped / not run
Failures: output or file reference
Artifacts: screenshots or PDFs, synthetic data only
Run by:
```
