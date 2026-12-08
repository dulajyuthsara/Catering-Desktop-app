---
name: inventory-management
description: Implements and reviews rental stock, stock movements, reservations, date-range availability by peak simultaneous demand, shortage overrides, overdue, damaged and lost stock, and low-stock warnings. Use for any change that reads or affects equipment quantities or tells staff whether items are free.
---

# Inventory Management

## Purpose
Tell staff the truth about what they can promise for given dates and what is physically in the store.

## When to use
Item stock, availability checks, reservations, overrides, stock adjustments, low-stock warnings, or any feature that displays a quantity.

## Scope and responsibilities
In: the stock model, the availability engine, override records, adjustments.
Out: recording trips, returns and losses (`rental-operations`), booking status (`booking-management`), table design (`sqlite-database`).

## Relevant requirements
Q3 (low-stock warning), Q4 and Q5 (fixed price; dates affect stock only), Q9 (staff decide on conflicts), Q10 (reserve on confirmation), Q11 (several trips), Q13 and Q14 (missing and lost).

## Required input
Item, from-date, to-date, requested quantity, the booking being edited if any, today's date in Asia/Colombo, and current physical stock.

## Standards
**Two separate concepts.** *Physical stock* is where units are now: `on_hand`, `damaged`, `out`. Only movements change it. *Reservations* are promises over dates: `remaining` units on confirmed bookings. Confirming changes no physical quantity, and dispatching turns `remaining` into `out`. Definitions: `docs/ai/BUSINESS_INVARIANTS.md`.

**Availability**

```text
pool        = on_hand + out (all bookings)
demand(day) = out units still held on that day + remaining units booked for that day
available   = pool - max(demand(day)) over the requested days, from today onward
short       = max(0, requested - available)
```

- **Never sum overlapping bookings.** Two bookings that overlap the request but not each other can use the same units.
- **Never subtract dispatched units twice.** `on_hand` already excludes them. Adding `out` back into the pool and counting it once as demand keeps each unit in one place.
- Dates are inclusive at both ends: an item due back on the 3rd is not free on the 3rd (provisional, PC-20). Periods overlap when `a.from <= b.to AND b.from <= a.to`. Keep the boundary rule in one function.
- Overdue units are held with no end date until returned (I-13).
- Aggregate lines for the same item within a booking before checking.

Method, amendment rule and worked proof: `.claude/skills/inventory-management/references/availability-algorithm.md`.

**Overrides.** If short, return the quantities and the peak date. On explicit override, recalculate inside the transaction and store booking, item, period, requested, available, short, operator, reason and time (I-06). An override permits over-promising only. Dispatch still stops at `on_hand` (I-07).

**Adjustments.** Opening stock, purchases, corrections, repairs and write-offs are movements with a reason and operator. If a decrease leaves future bookings short, save the true count and list the affected bookings.

**Low stock.** Optional threshold per item, compared with units available today (provisional, PC-05). No threshold means no warning.

## Business rules and invariants
I-01 to I-13. Rental price is never part of this skill: days do not change charges (F-02).

## Workflow
1. Name the physical and reservation effects of the change separately.
2. Write the expected numbers by hand for the cases in the test file.
3. Implement the calculation as a pure function, and load its data with one repository query.
4. Run check and write in one `IMMEDIATE` transaction.
5. Reconcile `owned = on_hand + damaged + out` after each test.

## Edge cases
- Three partly overlapping bookings; adjacent bookings; one-day bookings.
- Partly dispatched, partly returned, overdue, or cancelled after dispatch.
- Amending a booking: exclude its own demand, then require `out + remaining` for the new values.
- Already over-committed: the raw result is negative. Show "0 available, already over by N".
- A period that starts in the past: check from today onward. A fully past period skips the check and is audited.
- Damage or loss that makes another confirmed booking short: surface it. It is not an override.
- An item archived while booked or out: existing bookings continue and new ones are blocked.

## Security considerations
Recalculate in the main process and never accept availability from the renderer. Validate quantities as positive integers. Without logins, the operator name is a label and not proof of identity (PC-15, PC-19).

## Testing requirements
Every case in `.claude/skills/inventory-management/references/inventory-test-cases.md`, plus a randomized comparison between the engine and a slow day-by-day count, using a fixed seed.

## Verification checklist
- [ ] Peak demand is used, and no code sums overlapping bookings.
- [ ] Moving units from `remaining` to `out` leaves availability unchanged.
- [ ] Drafts have no effect, and confirmation needs no payment.
- [ ] An override is audited and cannot cause negative stock.
- [ ] All screens use the same engine and show the same number.

## Definition of done
All listed cases pass with recorded output, stock reconciles, and the business logic gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/inventory-management/references/availability-algorithm.md`
- `.claude/skills/inventory-management/references/inventory-test-cases.md`
- `docs/ai/BUSINESS_INVARIANTS.md`

## Expected output
The change, a worked numeric example, test output, and any bookings or `PC` items affected.
