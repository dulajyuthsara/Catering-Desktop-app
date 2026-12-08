---
name: rental-operations
description: Implements and reviews multi-trip equipment dispatch and return, partial trips, missing, damaged and lost items, replacement charges, recoveries, return deadlines and due or overdue alerts. Use when recording equipment leaving or coming back, settling losses, or building return reminders.
---

# Rental Operations

## Purpose
Know at any moment which units each customer still has, and settle every unit that does not come back in good condition.

## When to use
Dispatch, return, missing, damage, loss, recovery, replacement charges, return alerts, or stock reconciliation after an event.

## Scope and responsibilities
In: trips, per-line outstanding quantities, incidents, deadlines, alerts.
Out: date availability (`inventory-management`), balance formula (`financial-accounting`), bill layout (`invoice-generation`).

## Relevant requirements
Q11 (several trips each way), Q12 (reminders for the respondent and the boss), Q13 (pay or return by the next day), Q14 (full price per item), SR 4.5.

## Required input
Booking and lines, trip date and time, quantities by condition, operator, current `on_hand`, and replacement prices (PC-04).

## Standards
**Quantities per booking line:** `out = dispatched - good - damaged - lost`. Every screen and alert derives from this.

**Dispatch trip.** Header plus lines. For each line, require `quantity <= on_hand` and `quantity <= remaining`. Effect: `on_hand` down, `out` up. Save all lines or none.

**Return trip.** For each line, staff enter good and damaged quantities, with `good + damaged <= out`. Effect: `out` down, `on_hand` up by good, `damaged` up by damaged. A normal partial return leaves the rest `out`, and that is not "missing".

**Missing.** When staff mark a collection as the one where everything should have come back, the shortfall is flagged missing with a resolve-by date of the next calendar day (Q13; interpretation in PC-21). The units stay `out`. The flag drives a list, not stock or money. Passing the deadline raises an alert and charges nothing by itself.

**Incidents.** A damaged return or confirmed loss creates an incident with item, quantity, cause and price snapshot.

| Event | Stock effect | Money effect |
|---|---|---|
| Damage recorded | `out` to `damaged` | Proposes a replacement charge at full price (Q14); staff confirm or waive with a reason (PC-22) |
| Damage repaired | `damaged` to `on_hand` | None automatic |
| Damage written off | `damaged` down, `owned` down | None automatic |
| Loss confirmed | `out` down, `owned` down | Proposes a replacement charge at full price |
| Lost unit recovered | `owned` up, to `on_hand` or `damaged` | Linked credit for the charge; a refund only if staff record one |

One incident has at most one active charge (F-11). A quantity belongs to one incident, so a unit returned damaged cannot also be lost.

**Corrections.** A trip entered wrongly is reversed by a linked correcting entry. Refuse a correction that would make any quantity negative.

**Alerts** are derived each time, never stored as flags: due tomorrow, due today, overdue, missing past deadline. They appear on the dashboard and as local Windows notifications. Timing is a setting (PC-13). Show customer, phone, items and quantities, because the next step is a phone call.

## Business rules and invariants
I-01, I-02, I-07 to I-13, F-06, F-11. No override applies to dispatch or return limits. There is no late or extra-day charge (Q5).

## Workflow
1. Write the before and after quantities for the event.
2. Validate against current rows inside one `IMMEDIATE` transaction with a request ID.
3. Write the trip, movements, incidents, charge and audit entry together.
4. Let booking status and alerts derive from the result.
5. Replay `.claude/skills/rental-operations/references/lifecycle-scenarios.md`.

## Edge cases
- The second trip goes out before the first comes back.
- More units come back than expected: refuse, and suggest checking another booking for that customer.
- Missing units arrive before, on or after the deadline.
- Loss charged and paid, then recovered.
- Part of a missing quantity is returned and the rest is lost.
- Replacement price not set: the loss is recorded and the charge waits, clearly marked.
- Booking cancelled while units are out. The computer was off on the due date.

## Security considerations
Validate all quantities in the main process. Waiving a charge, confirming a loss and correcting a trip always record operator and reason.

## Testing requirements
Every scenario in the reference file, boundary quantities (zero, exact, one over), double submission, and a forced failure in mid-transaction.

## Verification checklist
- [ ] Conservation holds after every event: `owned = on_hand + damaged + out`.
- [ ] Each unit dispatched is returned good, returned damaged, lost, or still out.
- [ ] A missed deadline neither clears items nor charges automatically.
- [ ] A loss charge cannot be created twice.
- [ ] Recovery leaves the original charge visible with a linked credit.
- [ ] Alerts work offline and after the computer was off.

## Definition of done
All scenarios reproduce the expected numbers with recorded output, and the business logic gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/rental-operations/references/lifecycle-scenarios.md`
- `docs/ai/BUSINESS_INVARIANTS.md`, `docs/ai/PENDING_CONFIRMATIONS.md`

## Expected output
The change, before and after quantities for a worked event, test results, and unresolved policy questions.
