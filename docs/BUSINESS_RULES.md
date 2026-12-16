# Business Rules

Date: 2026-12-08. Reader: TriVista Labs engineers, and the project owner who checks that the numbers are what the client expects.

**What this is for.** `docs/ai/BUSINESS_INVARIANTS.md` states each rule. This file shows where each rule is enforced in the code and which test proves it, then works the hard cases through with numbers.

**Based on.** The code in `src/` and the tests in `tests/`, read on 2026-12-08. Every worked example is copied from a named test, so the numbers are what the code produces when that test passes. I did not run the tests myself. All names, amounts and dates are invented. Amounts are LKR. Test code uses cents (`375_000` is 3,750.00).

## 1. Where each invariant is enforced and tested

Paths: `svc/` is `src/main/services/`, `dom/` is `src/main/domain/`, `doc/` is `src/main/documents/`. "SQL" is `src/main/database/migrations/0001_initial.sql`. Test files are in `tests/integration/` unless a folder is given.

### Inventory

| ID | Enforced in | Proved by |
|---|---|---|
| I-01 | SQL: CHECKs on `items` quantities | `items.test.js`: "the database itself refuses a quantity change without a movement"; `simulation.test.js` |
| I-02 | SQL: triggers `stock_movements_apply`, `items_stock_needs_movement`; `owned_qty` is generated | Same two tests; "ST-06: a failure after the movement saves nothing" |
| I-03 | `dom/availability.js`; view `v_booking_operations` (`remaining_qty` only for confirmed) | `bookings.test.js`: "a draft reserves nothing and may be incomplete" |
| I-04 | `svc/bookings.service.js` (`confirm`) | `bookings.test.js`: "AV-13: confirming reserves at once, without a payment" |
| I-05 | `dom/availability.js` | `tests/unit/availability.test.js`: AV-01 to AV-08, "randomized: the engine equals a day-by-day count" |
| I-06 | `svc/bookings.service.js`; table `booking_overrides` (permanent) | `bookings.test.js`: "OV-02 and OV-03...", "OV-04..." |
| I-07 | SQL: `booking_items` CHECK `dispatched_qty <= quantity`; `svc/rentals.service.js` checks store stock | `rentals.test.js`: "OV-05 and I-07..."; `tests/e2e/rentals.spec.js`: "more than is in the store is refused beside the line..." |
| I-08 | SQL: `booking_items` CHECK on returned and lost | `rentals.test.js`: "RL-03: quantities that cannot be true are refused" |
| I-09 | `svc/rentals.service.js` (`resolveDamage`); stock type `damage_in_store`, `repair`, `write_off` | `rentals.test.js`: "damaged units (I-09)" group; `items.test.js`: "ST-04 and ST-05..." |
| I-10 | `svc/rentals.service.js`, `svc/alerts.service.js` | `rentals.test.js`: "RL-05..."; `dashboard.test.js`: "missing units are announced near the deadline and nobody is charged by a date (I-10)" |
| I-11 | `svc/rentals.service.js` (`confirmLost`, `recoverLoss`) | `rentals.test.js`: "RL-02..."; `payments.test.js`: "FN-04..." |
| I-12 | `svc/bookings.service.js` (`cancel`) | `rentals.test.js`: "RL-04: cancelling keeps what is out in the collection list" |
| I-13 | `dom/availability.js` | `availability.test.js`: "AV-05, I-13..."; `rentals.test.js`: "RL-05..." |

### Financial

| ID | Enforced in | Proved by |
|---|---|---|
| F-01 | `src/shared/money.js`; `_cents` integer columns | `tests/unit/shared.test.js`: "money (F-01)" group; `tests/unit/pricing.test.js`: "F-01: large totals stay exact, and what cannot be exact is refused" |
| F-02 | `dom/pricing.js` | `tests/unit/pricing.test.js`: "F-02: the number of days never changes the price"; `bookings.test.js`: "rent is the same for one day and for ten" |
| F-03 | SQL: `number_sequences_never_go_back`, unique `invoices.number` and `sequence`; `src/main/backup/marker.js` | `invoices.test.js`: "IN-08 and F-04..."; `restore.test.js`: "RS-06: invoice numbers are never given out twice (F-03)"; `items.test.js`: "F-03: the next invoice number can only move forward" |
| F-04 | SQL: triggers on `invoices`, `invoice_lines`; `dom/invoice-snapshot.js` | `invoices.test.js`: "IN-09 and later changes never reach an issued invoice"; `documents.test.js`: "IN-09: a reprint after every change is the same document" |
| F-05 | SQL: copied name and price columns in `booking_items`, `booking_menu_items` | `bookings.test.js`: "a catalogue change never touches a booking"; `menu.test.js`: "F-05: changing the menu never touches a booking" |
| F-06 | SQL: no-update and no-delete triggers | `payments.test.js`: "F-06..."; `expenses.test.js`: "F-06: the database refuses to change or delete an expense" |
| F-07 | SQL: `amount_cents > 0` CHECKs; direction from `type` | Service-level only: `expenses.test.js` "missing details, future dates and a booking are refused" (amounts 0 and -5). No test inserts a bad row straight into the database |
| F-08 | SQL: view `v_booking_balances` | `payments.test.js`: "every balance equals a direct sum over its entries"; `documents.test.js`: "printed lines add up to the total, and the balance is the shared one (F-08)" |
| F-09 | `svc/reports.service.js` | `reports.test.js`: "the monthly result is payments received less refunds and expenses (F-09)"; `invoices.test.js`: "F-09: issuing, revising and voiding never create income" |
| F-10 | `svc/reports.service.js`, `dom/pricing.js` | `menu.test.js`: "F-10: an estimate is never posted as an expense or anything else"; `reports.test.js`: "food profit is an estimate..." |
| F-11 | SQL: unique index `booking_adjustments_one_charge_per_loss` | `rentals.test.js`: "F-11: the database itself refuses a second charge for one incident" |
| F-12 | `svc/payments.service.js`; no deposit type exists | `bookings.test.js` "AV-13..." (confirm without payment). Nothing tests that deposits are absent |
| F-13 | `dom/invoice-snapshot.js`, `src/main/documents/` | `invoices.test.js`: "F-13: cost, margin, internal notes and shortages are never copied"; `documents.test.js`: "F-13: no cost, margin, internal instruction, shortage note or reason" |

### System

| ID | Enforced in | Proved by |
|---|---|---|
| S-01 | No network code in `src/main`; local fonts | `documents.test.js`: "a document loads only bundled fonts and the stored logo (S-01)"; the whole-program offline run is manual (TEST_PLAN M-12) |
| S-02 | `src/main/app/windows.js`, `ipc-bridge.js`, `ipc/registry.js`, `protocol.js` | `tests/unit/app-windows.test.js`, `tests/unit/app-ipc-bridge.test.js`, `preload-contract.test.js` |
| S-03 | Services write the action and its log row in one transaction | `payments.test.js`: "a failed audit entry keeps the payment out as well (S-03)"; `expenses.test.js`: "S-03: without its log entry an expense is not saved"; `menu.test.js`: "S-03..." |
| S-04 | `src/main/backup/pre-migration.js`, `database/migrator.js` | `app-startup.test.js`: "upgrade (S-04)" group; `backup.test.js`: "before a migration (S-04)" group |
| S-05 | `src/main/backup/` snapshot and checks | `backup.test.js`: "making a backup (S-05)" group |
| S-06 | `src/main/app/paths.js` | `tests/unit/app-paths.test.js`; `backup.test.js`: "BK-09: live records in a synced folder are refused" |
| S-07 | `src/main/app/startup.js`, `recovery.js` | `app-startup.test.js`: three "(S-07)" tests; `app-runtime.test.js`: "recovery screen (S-07)" group |
| S-08 | Backup message text in `src/main/backup/` | `backup.test.js`: "S-08: no message claims that a file reached the internet". Google Drive, confirmed by Google: `src/main/drive/index.js`, `google-drive.test.js`: "a full Drive and a copy that arrived damaged are never called saved" |
| S-09 | `src/main/backup/restore.js` | `restore.test.js`: "restoring (S-09)" and "RS-03: interruptions" groups; `app-runtime.test.js`: "restore while working (S-09)" |
| S-10 | `electron-builder.yml`: `deleteAppDataOnUninstall: false`; data in `%ProgramData%` | **No automated test.** Manual: TEST_PLAN M-02 |
| S-11 | `src/shared/dates.js` | `tests/unit/shared.test.js`: "AV-18: just after midnight in Colombo is the new day..."; `activity.test.js`: "the day is the day in Colombo, not in UTC (S-11)" |

## 2. Rules that are not in the invariants table

| Rule | Where | Test |
|---|---|---|
| Booking status moves: draft to confirmed or cancelled, confirmed to completed or cancelled, completed back to confirmed. Cancelled is final | SQL trigger `bookings_status_transitions`; `dom/booking-status.js` | `bookings.test.js`: "every other move is refused" |
| Going back in food preparation (for example from cooking started) needs a reason | `dom/booking-status.js` | "going back in food preparation needs a reason (Q21)" |
| A confirmed booking cannot become empty. The customer is fixed once money, trips or an invoice exist | `svc/bookings.service.js` | "a confirmed booking cannot become empty...", "the customer is fixed once money, trips or an invoice exist" |
| A discount is an amount in rupees or a percentage off the whole price, with a reason, and never more than the price (PC-27, item 18 of CLIENT_CONFIRMATIONS; answered by the client on 2026-12-10 and 2026-12-11). A percentage is from 0.01 to 100 with up to two decimals, worked out to the nearest cent, half up, and follows the price while the booking is a draft (stored as `bookings.discount_bp`, schema version 5). At confirmation the amount is fixed and stays like every agreed price, even if lines change later. There is no "Reduce the price": the client said "no need reduce the price just discount" (2026-12-11), so a confirmed booking's price can only go up, with an extra charge. A reason is kept only with a discount. It shows on the totals and the booking page as "Discount 10%", and on the invoice as "Discount 10%" while the amount is still that share of the price, otherwise "Discount" | `dom/booking-draft.js` (`checkDiscount`); `src/shared/money.js`; `dom/invoice-snapshot.js` (`discountLabel`) | `bookings.test.js`: "PC-27: a discount comes off the whole price, needs a reason, and cannot be more than the price", "PC-27: the discount agreed at confirmation stays, like every agreed price", "PC-27: a percentage discount follows the price while a draft, then stays as the amount agreed", "PC-27: the invoice names the share while the amount is that share"; `tests/unit/shared.test.js`: "PC-27: a percentage discount is exact cents, half up..."; `migrations.test.js`: "0005: bookings.discount_bp..."; `invoices.test.js`: "the lines add up to the total, with a discount (PC-27) and credits last"; `e2e/bookings.spec.js`: "PC-27: a discount with a reason is taken off the total before confirming, and then stays" |
| A quotation (PC-29, item 19 of CLIENT_CONFIRMATIONS; answered by the client on 2026-12-11) can be printed or saved as a PDF for a draft or confirmed booking. It is not an invoice: it has no number, no payments and no balance, shows the agreed lines and a Total, and records nothing. It is refused for a cancelled or completed booking, for a booking with no lines, and while the business details are missing | `svc/invoices.service.js` `quotation`; `doc/invoice-v1.js` `quotationView`; `dom/invoice-snapshot.js`; `dom/booking-status.js` (`quote`) | `documents.test.js`: "quotations (PC-29)" group |
| An equipment set (PC-32, ADR 0011) has the price the owner types, not the sum of its items. A booking copies the set's name, contents and price when the set is added, and keeps them when the catalogue changes (F-05). The set's units join that item's one line (`booking_items.set_qty`), so stock, trips and losses stay per item. An item line charges only its units booked singly; a set line charges sets x agreed set price. After confirmation the set price stays; the number of sets may change, but not below what was already sent. A lost or damaged unit from a set is charged at its item's replacement price. The invoice shows a set as one line with only its name, the number of sets, the price and the amount, not the list of contents (the client, 2026-12-11) | `dom/booking-draft.js` (`assembleSets`, `assembleRentals`), `dom/pricing.js`, `svc/equipment-sets.service.js`; integrity checks in `database/integrity.js` | `equipment-sets.test.js` (10 tests, among them "the invoice shows a set as one line with its name only (PC-32)..."); `e2e/sets.spec.js` (2 tests) |
| A request sent twice (double click, restart) gives one result | `processed_requests` | "a double click saves one draft"; `payments.test.js`: "a double click and a restart record it once" |
| Paying more than owed needs a decision | `svc/payments.service.js` | `payments.test.js`: "paying too much needs a decision" |
| An old edit cannot overwrite a newer save (`version`) | Repositories | `items.test.js`: "detects an edit made on old information"; `customers.test.js`: "details are checked, and an outdated form cannot overwrite newer ones" |
| An issued invoice shows as outdated when the booking changes | View `v_booking_operations` | `invoices.test.js`: "a revision voids the old invoice and issues the new one together" |
| After confirmation an equipment line keeps its agreed price, and a plate keeps its agreed price while its food stays the same. Plates are matched by their food, so moving or removing one never opens another's price. The number of plates may change. To charge more, staff add an extra charge (F-05); there is no way to charge less after confirmation except the discount agreed before it (PC-27). The discount stays too (PC-27): "The discount agreed at confirmation stays" | `dom/booking-draft.js` | `bookings.test.js`: "a plate keeps its agreed price while its food stays the same (L3)", "plates are matched by their food, so moving or removing one does not open its price (P8-R2 L-2)" |
| A charge after confirming (replacement or cancellation) can be reduced in part or in full with "Reduce charge". The reduction names its charge, counts in every booking state, and all reductions of one charge never exceed it | `svc/payments.service.js` `creditCharge`; trigger `booking_adjustments_credit_fits`; integrity check | `payments.test.js`: "taking back part of a charge (H2)" |
| Price reductions recorded before 2026-12-11 (the "Reduce the price" action is removed, PC-27) still count in balances and print on invoices. They never take the price below nothing: reductions stop at the agreed price, and an amendment cannot bring the price below what was already taken off | `svc/payments.service.js` `postCredit`; `svc/bookings.service.js` `amend`; integrity check | `bookings.test.js`: "price reductions recorded before PC-27 stay within the agreed price (M3)"; `payments.test.js`: "a completed booking's charge can be reduced, and the price credit stays within the price" |
| Lost units that are found again are credited only if they are in good condition. Units found broken stay charged (Q14, PC-22); staff may still reduce that charge. A credit for found units never exceeds what is left of the charge | `svc/rentals.service.js` `recoverLoss`; `svc/payments.service.js` `addRecoveryCredit` | `rentals.test.js`: "lost units found broken stay charged, and only good ones are credited (Q14, PC-22)" |
| Units reported missing are not available from today until they are found or confirmed lost, also after the planned return date (I-10, I-13) | `dom/availability.js` `demandIntervals` | `availability.test.js`: "I-10, I-13: units reported missing have no return date either..."; `rentals.test.js`: "units reported missing are not promised again after the planned return date (I-10, I-13)" |
| A cancelled booking that still owes money, for example after a returned cheque, can take a payment. One that owes nothing cannot, even if it once had a charge | `dom/booking-status.js` | `payments.test.js`: "a cancelled booking that owes money after a returned cheque can be paid (M1)", "a cancelled booking whose charges were all taken back takes no payment (P8-R2 L-1)" |
| Items whose units are all back are not checked for stock again | `svc/bookings.service.js` `assessStock` | `bookings.test.js`: "items that are all back (H1)" |
| Dates that are over are not checked for stock, and the audit entry of the confirmation or change says so (AV-16) | `svc/bookings.service.js` | `bookings.test.js`: "dates that are over (AV-16, L2)" |
| A trip that leaves fewer units in the store than another booking due to go today still needs gets a warning, not a refusal: sending is a physical question and staff decide | `svc/availability.service.js` `waitingToday`; `pages/rentals/dispatch.js` | `rentals.test.js`: "L5: the trip sheet names other bookings that still need the item today" |

## 3. Worked examples

Each heading names the test the numbers came from.

### 3.1 Availability by peak simultaneous demand

Test: `tests/unit/availability.test.js`, "AV-01: overlapping bookings are not added up".

The business owns 200 plates. Three confirmed bookings: A needs 80 on days 1 to 4, B needs 70 on days 3 to 6, C needs 60 on days 5 to 8.

Same-day reuse (PC-20, item 15 of CLIENT_CONFIRMATIONS, answered by the client on 2026-12-11): equipment that comes back on a day may go out again that day. Each day has a morning, when equipment comes back, and the rest of the day, when it goes out. A booking holds its units from the second half of its first day to the morning of its last day. A one-day booking holds its day. So a booking that ends on the 4th and one that starts on the 4th do not overlap, but two that end on the same day do. A day's figure is what can go out on that day.

| Day | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Held to go out | 80 | 80 | 150 | 70 | 130 | 60 | 60 | 0 |

A new booking for days 1 to 8 sees a peak of 150 on day 3 (A and B) and day 5 gives 130 (B and C). Available = 200 - 150 = **50**, not 200 - 210 = -10, which is what adding up the bookings would say. The last day of a longer request is a return morning, so it is not counted.

Boundary (AV-10 and AV-11, PC-20), same file: with only A, a request for days 3 to 4 has 120 free, because A still holds 80 on day 3. A request for days 4 to 5 has all 200 free, because A comes back on the morning of day 4. A one-day event on day 4 can have all 200 too. A request for days 2 to 4 has 120 free, because A and the request both come back on the morning of day 4.

Units that are out count once (AV-02). Late units are never assumed back (AV-05, I-13): A's 80 plates were sent and have not come back, 120 are in the store, so the pool is 200. On day 5 the demand is 80 (late) + 70 (B) + 60 (C) = 210. A request for days 5 to 8, made on day 5, has **-10** available at the peak on day 5, so the new booking is short.

Late example from `rentals.test.js`, "RL-05": 200 owned, 60 sent out and due back on 11 December, and another booking for 180 starting on 13 December. On 12 December the 60 are still out, so 240 are needed and 200 exist: short **40**. The program shows the conflict. It changes no record and charges nothing.

### 3.2 Shortage and override

Test: `bookings.test.js`, "OV-01 and AV-09" and "OV-02 and OV-03".

200 plates owned. A confirmed booking holds 150 on 10 December. A draft asks for 100 on the same day. Confirm is refused with: total 200, committed 150, available 50, requested 100, short **50**, peak date 10 December, and the booking that holds the 150.

Override (OV-02, OV-03): a draft asks for 60 plates (50 owned), 25 chairs (20 owned) and 5 pots (5 owned). Staff must type a reason. Two rows are saved, one for each short item: plates (requested 60, available 50, short 10) and chairs (requested 25, available 20, short 5), each with the reason "Borrowing from a friend", the operator name and the peak date. The pots have no row, because they are not short. A blank reason is refused. The rows cannot be deleted.

If the shortage grows after the warning (OV-04): 100 owned, a draft for 110 (short 10). Another booking takes 30. Accepting "short 10" is refused, with the new figure 40. Accepting 40 works and saves 40.

The override never lets stock go negative (OV-05, `rentals.test.js`): 50 owned, booking for 60 accepted with a shortage of 10. Sending 60 is refused with "Only 50 are in the store". Sending 50 works. A further 1 is refused. Store: on hand 0, out 50, owned 50.

### 3.3 Several trips

Test: `rentals.test.js`, "RL-01: two trips out and two trips back". 200 plates owned, booking for 150.

| Step | On hand | Out | Remaining to send | Rental status |
|---|---|---|---|---|
| Start | 200 | 0 | 150 | not dispatched |
| Send 100 | 100 | 100 | 50 | partly out |
| Send 50 | 50 | 150 | 0 | out |
| Collect 90 | 140 | 60 | 0 | partly returned |
| Collect 60 | 200 | 0 | 0 | closed |

Owned stays 200 at every step. Sending 151 (RL-03) is refused. Collecting 101 after sending 100 is refused. Collecting 60 good and 41 damaged out of 100 is refused.

### 3.4 Missing, then lost, then found. One replacement charge

Test: `rentals.test.js`, "RL-02: damage, missing, loss and recovery, with the money". 200 plates, rental 25.00 each, replacement price 450.00. Booking for 150.

1. Send 150. Rent is 150 x 25.00 = **3,750.00**. Store: on hand 50, out 150.
2. Collect 100 good. On hand 150, out 50.
3. Last collection (marked "final"): 38 good and 4 damaged. On hand 188, out 8, damaged 4. The 8 not returned are **missing**, deadline 11 December. The 4 damaged units get a proposed charge. Outstanding is still 3,750.00: nothing is charged by itself (PC-22).
4. Staff charge the damage: 4 x 450.00 = 1,800.00. Outstanding 5,550.00.
5. On 11 December 3 missing units come back good. On hand 191, out 5. Staff confirm the last 5 as **lost** and charge them: 5 x 450.00 = 2,250.00. Outstanding 7,800.00. Owned drops to 195 (the loss is recorded once, I-11).
6. Staff repair 2 damaged units and write off 2. On hand 193, damaged 0, owned 193.
7. 2 of the lost plates are found in the hall, in good condition. The program makes a recovery **credit** of 2 x 450.00 = **900.00**, and puts the 2 units back: on hand 195, owned 195. Had they been found broken, they would go back as damaged and stay charged.

Final: outstanding 3,750.00 + 1,800.00 + 2,250.00 - 900.00 = **6,900.00**. Adjustments, in order: replacement charge 1,800.00, replacement charge 2,250.00, recovery credit 900.00. Repairing or writing off damaged units does not change the money.

One charge for each incident: the same test file has "F-11: the database itself refuses a second charge for one incident". Charging a loss that was already charged is refused as an invalid state (RL-03).

### 3.5 The balance formula

Test: `payments.test.js`, "FN-01: advance, two instalments and a refund, which never lowers the price (PC-27)".

Booking: 100 items at 250.00 = 25,000.00, plus 120 plates at 650.00 = 78,000.00, plus transport 3,500.00. Total **106,500.00**. Formula: outstanding = charges - credits - net received.

| Step | Net received | Outstanding | Status |
|---|---|---|---|
| Nothing paid | 0.00 | 106,500.00 | unpaid |
| Advance 20,000.00 | 20,000.00 | 86,500.00 | part paid |
| Instalment 50,000.00 | 70,000.00 | 36,500.00 | part paid |
| Instalment 36,500.00 | 106,500.00 | 0.00 | paid |

### 3.6 Refund

Same test (its name is "FN-01: advance, two instalments and a refund, which never lowers the price (PC-27)"), then a refund of 5,000.00.

| Refund type | Credits | Net received | Outstanding | Status |
|---|---|---|---|---|
| Money back, price stays | 0.00 | 101,500.00 | 5,000.00 | part paid (the customer now owes it again) |

Payments received 106,500.00, refunded 5,000.00, net 101,500.00. Since 2026-12-11 (PC-27) a refund never lowers the price, and there is no "Reduce the price" action. Staff who want the customer to pay less agree a discount before the booking is confirmed. An older booking may still show a price reduction recorded before that date: it counts in the balance as before.

Reversal, not refund (FN-03): a 50,000.00 booking, a 15,000.00 cheque received (outstanding 35,000.00). The bank returns it, staff reverse it on 5 January with the reason "Returned by the bank". Outstanding goes back to 50,000.00 and status unpaid. The December income total still shows 15,000.00. The reversal appears in January. A second reversal of the same entry is refused.

A loss after full payment (FN-04): 100 items at 400.00 paid in full (40,000.00). 100 sent, 95 back, 5 lost and charged at 450.00: outstanding 2,250.00. Case one, unpaid: 2 units found, credit 900.00, outstanding 1,350.00, part paid. Case two, already paid 2,250.00: the same credit leaves outstanding **-900.00**, status in credit.

### 3.7 Cancelling before and after preparation starts or equipment is sent

Tests: `bookings.test.js`, "nothing is charged before preparation starts, and only an agreed amount afterwards" and "PC-31: once equipment is sent, a cancellation may be charged, with food or without, before any preparation".

A booking with a plate for 20 guests. Before ordering and cooking, and with no equipment sent: a cancellation charge of 500.00 is refused (Q21). Staff mark "ingredients ordered". Now a cancellation charge of 500.00 is accepted. Outstanding is 500.00, one charge is saved, and a double click does not charge twice. A payment of 500.00 makes the booking paid.

Equipment (PC-31, answered by the project owner on 2026-12-09): once any equipment was sent out, a charge is accepted too, even before food preparation starts, even if everything came back, and also for an equipment-only booking. The program never adds the charge itself. `cancellationMayCharge` in `src/main/domain/booking-status.js` decides, and the booking shows it as `actions.cancelWithCharge`.

Money already received (FN-02): a booking for 100 items at 600.00 = 60,000.00. The customer paid an advance of 10,000.00. Cancelled with no refund decision: outstanding is **-10,000.00**, status in credit, decision "refund later". Cancelled with a refund of 10,000.00 recorded at the same time: outstanding 0.00, entries payment and refund, decision "refunded". A refund of 10,000.01 is refused and the booking stays confirmed.

If equipment was already sent (RL-04), cancelling gives back only what was not sent. The 100 units out stay on the collection list. When 12 December comes they show as overdue until collected.

### 3.8 Invoice: revise and supplement

Test: `invoices.test.js`, "corrections (PC-24, ADR 0007)" group.

Booking for 10 items at 25.00. INV-0001 is issued for **250.00**. Staff change the quantity to 12. INV-0001 shows as "outdated". Staff revise it with a reason: INV-0001 is voided and stays in the list, INV-0002 is issued for **300.00** and points to INV-0001. What the customer owes is 300.00, from the booking and not from the invoices.

Later charge: from INV-0001 (250.00), 10 units are sent and 2 are lost. A supplementary invoice INV-0002 is issued for **900.00**: the replacement charge, 2 x 450.00, and nothing else. A revision of INV-0001 afterwards makes INV-0003 for **1,150.00** (250.00 + 900.00). The list of issued invoices then shows only INV-0003. An invoice cannot be voided while a supplement refers to it.

### 3.9 Expense corrected in an earlier month

Test: `expenses.test.js`, "an earlier month stays as it was reported". Today is 8 December 2026.

An expense of 8,400.00 for vegetables was recorded on 20 November. Staff find the amount was wrong. A correction dated 20 November is refused: the message names December 2026. A correction dated today with the reason "Wrong amount" and the right amount of 9,000.00 is accepted. It creates a reversal of 8,400.00 and a new entry of 9,000.00, both dated 8 December.

| Month | Total |
|---|---|
| November | 8,400.00 (as it was reported) |
| December | 600.00 (9,000.00 - 8,400.00) |

The original, its reversal and the new entry all stay in the list. An expense can be corrected once. A second mistake corrects the new entry.

### 3.10 Monthly net cash, and the cash book

Test: `reports.test.js`, comment above `twoMonths` and "the monthly result is payments received less refunds and expenses (F-09)", "the cash book starts where the month before ended, and holds cash only".

| | November | December |
|---|---|---|
| Payments received | 10,000.00 cash + 5,000.00 transfer + 3,000.00 cheque = 18,000.00 | 2,500.00 cash - 3,000.00 returned cheque = -500.00 |
| Refunded | 0.00 | 500.00 |
| Expenses | 2,000.00 cash + 4,000.00 transfer = 6,000.00 | 1,200.00 - 1,200.00 + 1,000.00 = 1,000.00 |
| **Net cash result** | **12,000.00** | **-2,000.00** (-500.00 - 500.00 - 1,000.00) |

Cash book (cash only): November opens at 0.00 and closes at 8,000.00 (10,000.00 in, 2,000.00 out). December opens at 8,000.00: +2,500.00 payment, -1,200.00 fish, -500.00 refund, +1,200.00 reversal of the fish expense, -1,000.00 correction. It closes at **9,000.00**. The transfer and the cheque never enter the cash book. A report for 3 to 4 December opens at 8,000.00, so the cash of the first day is not counted twice.

Issuing an invoice for 26,000.00 changes none of these figures (same test file, "an invoice is never income (F-09)").

### 3.11 Estimated profit

Test: `menu.test.js`, "worked example: 150 plates, to the cent". A plate of four food items sells for 550.00 and costs 278.50.

| Figure | Value |
|---|---|
| Profit per plate | 271.50 |
| 150 plates: revenue | 82,500.00 |
| Cost | 41,775.00 |
| Profit | 40,725.00 |
| Margin (profit / price) | 49.36% |
| Markup (profit / cost) | 97.49% |

For 120 plates the same plate gives revenue 66,000.00, cost 33,420.00, profit 32,580.00.

A food item with no cost entered (PC-08) is not a cost of zero. The plate shows no profit and says how many items have no cost. In `reports.test.js` ("food profit is an estimate...") a November booking of 100 plates at 250.00 with cost 150.00 gives revenue 25,000.00, cost 15,000.00, profit 10,000.00, margin 40%. A December booking with one food item that has no cost shows no cost and no profit, and says "1 without a cost". The figures are never part of the cash result.
