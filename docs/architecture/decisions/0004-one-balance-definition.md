# 0004. One definition of balance and derived status, in SQL views
Status: Accepted
Date: 2026-12-08

**Context:** F-08. A balance appears on the booking, customer, invoice, dashboard and reports, and lists filter by it.

**Decision:** `v_booking_balances` is the only balance formula. `v_booking_operations` is the only definition of the rental, catering, invoice and "in progress" statuses. Line totals are calculated once, by `domain/pricing.js`, and stored on the booking in the same transaction as the lines. A CHECK ties the stored total to its parts.

**Alternatives:** A JavaScript function applied to loaded rows. Lists could then not filter or page by balance in SQL, and a second formula would appear.

**Consequences:** "Overdue" depends on today, so queries add it: `out_qty > 0 AND return_date < :today`.

**Verification:** Tests recompute balances independently from the raw entries.
