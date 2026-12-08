---
name: booking-management
description: Implements and reviews customers, catering-only, rental-only and combined bookings, draft quotations, confirmation, amendments, cancellation, price snapshots and the separate booking statuses. Use when working on order entry, booking lifecycle, customer records or event scheduling.
---

# Booking Management

## Purpose
Record what was agreed with a customer, and move it safely from quote to completion without mixing up commercial, operational and money states.

## When to use
Customer records, order entry, confirmation, amendment, cancellation, completion, event lists, or any new status.

## Scope and responsibilities
In: customers, booking header and lines, status transitions, price snapshots, amendments, cancellation.
Out: availability maths (`inventory-management`), trips (`rental-operations`), plate pricing (`catering-menu-costing`), balances (`financial-accounting`).

## Relevant requirements
Q4 and Q5 (fixed event price), Q6 (order details), Q7 (food lines), Q9 and Q10 (conflict and reservation), Q18 (advance optional), Q21 (cancellation). SR 4.3 allows catering and rental on one order.

## Required input
Customer name, phone and address; event name or type, event date and place; time needed; transport note and optional charge (PC-23); rental period if there are rental lines; food lines and serving counts; operator.

## Standards
**Five separate statuses.** Never merge them into one field:

| Dimension | Values | Stored or derived |
|---|---|---|
| Commercial | draft, confirmed, completed, cancelled | Stored |
| Catering | not applicable, pending, preparing, served | Stored |
| Rental | not applicable, not dispatched, partly out, out, partly returned, closed; plus an overdue flag | Derived from trips |
| Payment | unpaid, part paid, paid, in credit | Derived from the balance |
| Invoice | not issued, issued, void | Derived from invoices |

Transitions and guards: `.claude/skills/booking-management/references/status-model.md`.

**Snapshots.** Adding a line copies names, unit price, replacement price and unit cost. A draft may offer "update to current prices" as a visible action. After confirmation, catalogue changes never reach the booking (F-05).

**Prices.** Rental line = quantity x event price. Staff may edit the agreed line price before confirmation; store the catalogue price beside it. There is no discount feature (PC-27).

**Confirmation** needs a customer, event date, at least one line, a valid rental period for rental lines, and an availability result. It never needs a payment.

**Amendment.** Changing items, quantities or dates on a confirmed booking rechecks availability, keeps existing snapshots, and records before and after. A quantity cannot drop below what was dispatched. If an invoice is issued, follow the correction rules in `invoice-generation`.

**Cancellation.** Sets `remaining` to zero and leaves dispatched units `out` until returned (I-12). Nothing is charged or refunded automatically. If preparation had started, show that fact and let staff record what was agreed (PC-14).

**Completion** is operational: food served and all rental units resolved. A completed booking may still owe money and stays in the receivables list.

**Customers.** Phone is a search key and not a unique key, because families and companies share numbers. Warn on likely duplicates. Archive rather than delete a customer with bookings.

## Business rules and invariants
I-03, I-04, I-06, I-12, F-02, F-05, F-12, S-03.

## Workflow
1. Identify which status dimension the change touches.
2. Check the transition table, and add guards before adding states.
3. Define the service contract with its transaction and audit entry.
4. Use the availability engine and the balance function. Do not recalculate either here.
5. Test allowed and refused transitions.

## Edge cases
- Catering-only: no rental period and no availability check. Rental-only: no serving count.
- The rental period starts before the event date or ends after it. It should normally include the event: warn, do not block.
- Cancelled after partial dispatch or after a payment.
- Event date moved after confirmation or after dispatch.
- A past event entered late, or opening data at go-live (PC-30).
- Two staff open the same draft and confirm in turn: the second gets a stale-version message.
- All lines removed from a confirmed booking: require cancellation instead.

## Security considerations
Customer contact data is personal: show it where needed, keep it out of logs, and escape all free text. Validate transitions in the main process.

## Testing requirements
Each allowed and refused transition; all three booking types; price change after confirmation; amendment with and without a shortage; cancellation before dispatch, after partial dispatch and after payment; completion with an unpaid balance.

## Verification checklist
- [ ] No code reads one status dimension to infer another.
- [ ] Derived statuses are calculated and not stored as editable values.
- [ ] Confirming works with zero payments.
- [ ] Cancelling does not increase `on_hand`.
- [ ] Each transition writes an audit entry in the same transaction.

## Definition of done
Transitions match the status model, tests pass with recorded output, and the requirements and business logic gates pass.

## References
- `.claude/skills/booking-management/references/status-model.md`
- `docs/ai/PROJECT_CONTEXT.md`, `docs/ai/BUSINESS_INVARIANTS.md`

## Expected output
The change, the transitions affected, test results, and any policy question raised as a `PC` item.
