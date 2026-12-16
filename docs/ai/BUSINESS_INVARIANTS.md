# Business Invariants

Conditions that must hold after every committed transaction, whatever the implementation. Cite the ID in code comments, tests and reviews. Changing one needs the project owner's approval and an update to this file first.

"Enforce" names the strongest layer that must guarantee the rule. A check in the renderer never counts as enforcement.

## Vocabulary

| Term | Meaning |
|---|---|
| `owned` | Units the business owns, in any condition or place |
| `on_hand` | Serviceable units physically in store |
| `damaged` | Units in store that cannot be rented until resolved |
| `out` | Units with customers: dispatched - returned good - returned damaged - confirmed lost |
| `missing` | A flag on part of `out`: expected at a collection and not handed over |
| `remaining` | Booked units not yet dispatched |
| `pool` | `on_hand + out`: units that could serve a booking once back |

## Inventory

| ID | Invariant | Enforce |
|---|---|---|
| I-01 | `on_hand`, `damaged` and `out` are never negative | DB constraint and transaction |
| I-02 | `owned = on_hand + damaged + out`. Every change is a recorded stock movement; no direct edits | Service; reconciliation test |
| I-03 | Draft quotations reserve nothing | Availability query |
| I-04 | Confirmation reserves stock immediately, with or without a payment | Service |
| I-05 | Availability for a period is `pool` minus **peak simultaneous** demand in it. Each unit is counted once, as `remaining` or as `out` | Availability engine |
| I-06 | A shortage is accepted only through an explicit override that stores who, when, why, requested, available and short quantities | Service, same transaction |
| I-07 | A dispatch never exceeds `on_hand` or the line's `remaining`. No override applies to this | DB constraint and transaction |
| I-08 | Per booking line: returned good + returned damaged + confirmed lost <= dispatched | DB constraint or transaction |
| I-09 | Damaged units are unavailable until a recorded repair or write-off | Service |
| I-10 | Missing units stay in `out` until returned or confirmed lost. No timer, status change or cancellation clears them | Service |
| I-11 | A confirmed loss reduces `owned` exactly once. A recovery is a new movement with a linked financial correction | Service |
| I-12 | Cancelling releases only `remaining`. Units in `out` come back only through a return | Service |
| I-13 | Overdue units are unavailable until actually returned, whatever the planned return date | Availability engine |

## Financial

| ID | Invariant | Enforce |
|---|---|---|
| F-01 | Money is stored and calculated as integer cents (LKR x 100). No floating-point money | Schema and shared money module |
| F-02 | Rental charge = quantity x fixed event price. The number of days is never a factor | Service |
| F-03 | Invoice numbers are unique, assigned once at issue, and never reused, including after void or restore | DB unique constraint and transaction |
| F-04 | An issued invoice is immutable and can be reproduced exactly from its own stored snapshot | Service |
| F-05 | Booking lines keep the name, price and cost agreed at the time. Catalogue changes never alter them | Schema (snapshot columns) |
| F-06 | Posted payments, refunds and expenses are never edited or deleted. They are corrected by linked reversals | Service; no delete path |
| F-07 | Transaction amounts are positive. Direction comes from the transaction type | DB check |
| F-08 | One formula, in one module: `outstanding = charges - credits - (payments - payment reversals - refunds + refund reversals)`. A negative result is customer credit | Financial service |
| F-09 | Cash income comes from payments only. Issuing an invoice never creates income | Reports |
| F-10 | Estimated menu cost is never posted as an expense or included in actual profit | Reports |
| F-11 | Each loss or damage incident produces at most one active replacement charge | DB unique constraint |
| F-12 | An advance is an ordinary payment and is never required. Security deposits do not exist | Service |
| F-13 | Customer documents never show cost, margin or profit | Invoice view model |

## System

| ID | Invariant | Enforce |
|---|---|---|
| S-01 | Every core function works with no network | Architecture; offline test |
| S-02 | The renderer has no access to the database, filesystem or Node.js | Electron configuration |
| S-03 | A business operation and its audit entry commit together or not at all | Transaction |
| S-04 | Migrations preserve all business records and run only after a verified backup | Migration runner |
| S-05 | A backup is a consistent, integrity-checked snapshot, never a raw copy of the open database | Backup service |
| S-06 | The live database never resides in a cloud-synchronized folder | Startup check |
| S-07 | A missing or damaged database is reported. It is never silently replaced with an empty one | Startup |
| S-08 | The app never states that a backup reached the cloud unless it verified that itself: a connected Google Drive returned the checksum of the same bytes (ADR 0012). For a synced folder it states only what it verified locally | UI text |
| S-09 | A restore validates the selected backup, takes a safety backup first, and leaves the previous database usable on failure | Restore service |
| S-10 | Upgrade and uninstall never remove business data | Installer |
| S-11 | Business dates are calendar dates in Asia/Colombo (`YYYY-MM-DD`). Event timestamps are UTC | Shared date module |
