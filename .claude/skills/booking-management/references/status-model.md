# Booking Status Model

## Commercial status (stored)

| From | To | Guard | Effect |
|---|---|---|---|
| - | draft | Customer present | No reservation |
| draft | confirmed | Required fields; availability is enough or overridden | `remaining` reserved; snapshots locked |
| draft | cancelled | None | Nothing to release |
| confirmed | cancelled | Operator and reason | `remaining` set to 0; `out` unchanged; no automatic money entry |
| confirmed | completed | Catering is served or not applicable; rental is closed or not applicable | No stock or money effect |
| completed | confirmed | Operator and reason, to correct a mistake | Audited reopening |

Anything else is refused. `cancelled` is final: a customer who returns gets a new booking, copied if convenient and checked again. `completed` ignores the balance.

## Catering status (stored)

`pending -> preparing -> served`, or `not applicable` when there are no food lines.

`preparing` records the moment vegetables are ordered or cooking starts. That is the client's cut-off for cancelling without payment (Q21), so store the time and operator. Moving back to `pending` is an audited correction.

## Rental status (derived)

Sum the booking's rental lines, and evaluate in this order:

| Condition | Status |
|---|---|
| No rental lines | not applicable |
| Nothing dispatched, and the booking is not cancelled | not dispatched |
| `out` = 0 and `remaining` = 0 | closed |
| Any unit returned or lost | partly returned |
| `remaining` > 0 | partly out |
| Otherwise | out |

- **Overdue** is a separate flag: `out > 0` and today is after the return date.
- A booking cancelled before any dispatch has `out` = 0 and `remaining` = 0, so it is closed.
- If staff decide not to send the rest, they amend the booked quantity. `remaining` then becomes 0.

## Payment status (derived from F-08)

| Condition | Status |
|---|---|
| Outstanding < 0 | in credit |
| Outstanding = 0 and charges > 0 | paid |
| Outstanding > 0 and net received > 0 | part paid |
| Outstanding > 0 and net received = 0 | unpaid |
| Charges = 0 and net received = 0 | no charge |

## Invoice status (derived)

`not issued`, `issued` when at least one non-void invoice exists, `void` when all are void.

## Combinations that are valid

| Situation | Commercial | Catering | Rental | Payment | Invoice |
|---|---|---|---|---|---|
| Event finished, customer pays next week | completed | served | closed | unpaid | issued |
| Cancelled after part of the dispatch | cancelled | pending | out, until returned | any | any |
| Paid in full, equipment overdue | confirmed | served | partly returned, overdue | paid | issued |
| Rental-only with an advance | confirmed | not applicable | not dispatched | part paid | not issued |
| Cancelled early, advance not yet refunded | cancelled | pending | not applicable | in credit | not issued |

In the last row the charges are zero after cancellation, so the advance shows as customer credit until a refund is recorded.
