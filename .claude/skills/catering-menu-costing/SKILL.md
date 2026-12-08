---
name: catering-menu-costing
description: Implements and reviews food menu items, per-serving selling price and cost, customized plate composition, serving counts, estimated food cost, gross profit, margin and markup, and cost snapshots. Use when working on menu management, catering order lines, plate pricing or menu profitability.
---

# Catering Menu Costing

## Purpose
Price a plate from the food items on it, and show staff what it is expected to cost and earn.

## When to use
Menu items, plate building, serving counts, cost entry, or margin displays and reports.

## Scope and responsibilities
In: menu catalogue, plate composition, estimates, cost snapshots.
Out: actual expenses and profit (`financial-accounting`), booking lifecycle (`booking-management`), script handling (`sinhala-localization`).

## Relevant requirements
Q7 (price per food item; plate price depends on its items), Q17 (English and Sinhala names), Q31 (cost per food item). Ingredient-level costing is **unconfirmed** (PC-09).

## Required input
Menu items with `name_en`, `name_si`, selling price and optional cost per serving; the plate's items with portions per plate; number of plates.

## Standards
All money is integer cents.

```text
plate_price    = sum(item_price x portions_per_plate)
line_revenue   = agreed_plate_price x plates
plate_cost     = sum(item_cost x portions_per_plate)
line_cost      = plate_cost x plates
gross_profit   = line_revenue - line_cost
margin %       = gross_profit / line_revenue x 100     (undefined when revenue is 0)
markup %       = gross_profit / line_cost x 100        (undefined when cost is 0)
```

**Worked example** (synthetic). Rice 120.00/55.00, chicken 280.00/165.00, dhal 80.00/30.00, salad 70.00/28.50 (price/cost): plate price 550.00, plate cost 278.50. For 120 plates: revenue 66,000.00, cost 33,420.00, gross profit 32,580.00, margin 49.36%, markup 97.49%.

- Divide only for display and round percentages to two places. Never feed a rounded percentage back into money.
- Label margin and markup in words. They are different numbers that people confuse.
- **Unknown cost is not zero.** If any item has no cost, show "Cost incomplete: 1 item has no cost" and do not present a margin as final.
- The plate price defaults to the sum (PC-07). Staff may agree another price before confirmation. Keep both and calculate profit from the agreed one.
- Portions per plate and plate counts are positive integers. Fractional portions are not confirmed.
- The booking stores a snapshot of each item's names, price, cost and portions. Catalogue edits affect new bookings only.
- Saved plate templates are a convenience copied into a booking, never a live link.

**Extensibility.** Read item cost through one function. If recipe costing is approved later, it can supply that value without touching bookings. Do not add ingredient, recipe or supplier tables now.

## Business rules and invariants
F-01, F-05, F-10, F-13. Every figure here is an **estimate**. It is never posted to the expense ledger, never reduces actual monthly profit, and never appears on customer documents. Expenses are general business costs (Q24), so actual profit per event cannot be calculated and must not be implied.

## Workflow
1. Confirm whether the figure needed is a price (customer-facing) or an estimate (internal).
2. Use the shared money module and write pure functions for plate and line totals.
3. Snapshot at the moment a line is added, and lock it at confirmation.
4. Label every internal figure "Estimated".
5. Test with the worked example and the edge cases.

## Edge cases
- Zero price (complimentary item), zero cost, or both: no division error, and percentages show as "-".
- Cost above price: show the loss clearly, do not hide or clamp it.
- The same food item added twice: merge it or show both, but count it correctly.
- Item archived after being booked. Price or cost changed between draft and confirmation.
- Different menus within one event, such as adult and child plates: separate lines.
- Plate count changed after confirmation: same snapshots, new quantity, audited.
- Only a Sinhala name or only an English name entered.

## Security considerations
Cost and margin are confidential to the business. Build customer documents from a separate view model that has no cost fields, instead of hiding them with CSS.

## Testing requirements
Exact expected cents for the worked example; zero and missing values; catalogue change after confirmation; proof that no expense or ledger entry is created; proof that invoice data has no cost fields.

## Verification checklist
- [ ] No floating-point money, and division only for display.
- [ ] Missing cost is distinct from zero cost.
- [ ] Old bookings do not change after a catalogue edit.
- [ ] Estimates are labelled and kept out of accounting and customer documents.
- [ ] No ingredient-level structures added.

## Definition of done
Worked values reproduce exactly in tests, separation from accounting is tested, and the business logic gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `docs/ai/PROJECT_CONTEXT.md` (Q7, Q17, Q24, Q31), `docs/ai/PENDING_CONFIRMATIONS.md` (PC-06 to PC-09)
- `docs/ai/BUSINESS_INVARIANTS.md`

## Expected output
The change, a worked calculation in cents, test results, and any pricing policy question.
