# Engineering Standards

Conventions shared by all code. Domain rules live in the skills, and rules that must never break are in [BUSINESS_INVARIANTS.md](BUSINESS_INVARIANTS.md). Accepted ADRs may refine anything here.

## Names

Use business words consistently in code, database and interface:

| Use | Not | Meaning |
|---|---|---|
| booking | order, job, reservation | The customer's agreement |
| item | product, asset | Rental equipment |
| menu item | dish, product | Food sold per serving |
| dispatch, return | issue, check-in | A trip out or back |
| damaged, missing, lost | broken, pending | Distinct states |
| payment, refund, credit, reversal | transaction (alone) | Distinct money events |
| operator | user (in audit data) | The person recorded as acting |

"Reservation" may describe the stock effect of a confirmed booking, never a separate record. Functions are verbs, booleans read as statements (`isOverdue`), and units appear in names (`priceCents`, `delayMs`).

## Money

- Integer cents from input to storage to calculation, using the one shared money module.
- Parse text without floats. Format only at the edge: `LKR 12,500.00`.
- Check that values are safe integers at every boundary.

## Dates

- Business dates are strings `YYYY-MM-DD` in Asia/Colombo, handled by the one shared date module. Timestamps are UTC ISO 8601.
- Never derive a business date with `toISOString()` or `new Date('YYYY-MM-DD')`.
- The clock is injected. Domain code never calls `Date.now()` itself.

## Functions and modules

- Domain functions are pure. Services own rules and transactions. Repositories own SQL. Handlers and screens are thin.
- Write a formula once. Before writing a calculation, search for an existing one.
- Keep files focused. If a file needs a table of contents, split it.
- Abstract after a second real use, not before.

## Errors and logging

- Throw typed errors with stable codes for expected problems, and let unexpected ones reach the shared handler.
- Never catch an error only to continue with a default.
- Messages for staff say what happened, whether the data was saved and what to do next.
- Logs are local, rotated and size-limited. They carry codes and IDs, not customer details.

## Audit

Record operator, time, action, entity, before and after values that matter, and the reason where required, for: confirmation, amendment, cancellation, reopening, override, stock adjustment, dispatch, return, loss, recovery, waiver, payment, refund, credit, reversal, invoice issue and void, settings, backup, restore and migration. Write it in the same transaction. Audit rows are never edited.

## Comments

Explain why, not what. Cite the rule when code looks odd without it: `// I-13: overdue units have no known return date`. Mark provisional behaviour with its ID: `// PC-14: staff type the agreed cancellation charge`. Do not leave commented-out code.

## Dependencies

Each one needs a reason, an acceptable licence, offline operation and active maintenance. Pin versions through the lockfile. Native modules and anything that runs an install script need an ADR.

## Performance

Starting targets on an ordinary office computer with about five years of data, to be confirmed by measurement:

| Action | Target |
|---|---|
| App ready after start | 4 s |
| Open a list or search | 300 ms |
| Availability check for a booking | 200 ms |
| Save a booking or payment | 300 ms |
| Create an invoice PDF | 3 s |
| Automatic backup | No visible freeze |

Measure before optimizing. Correctness, durability and security are never traded for speed.

## Repository content

The repository is public. Never add client documents, real data, databases, backups, generated invoices, logs, certificates or secrets. When development starts, the first task is a `.gitignore` that covers these before any such file can exist.

## Definition of done for any change

1. Meets its acceptance criteria, traced to a source.
2. Touched invariants are enforced and tested.
3. Relevant tests were run and the output kept.
4. Required review completed.
5. Relevant [quality gates](QUALITY_GATES.md) pass.
6. Documentation, traceability and status updated.
7. Remaining risks stated.
