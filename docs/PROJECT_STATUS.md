# Project Status

Last updated: 2026-12-16 (Asia/Colombo)

## Current phase

Handover preparation. Every module and every screen is built. On 2026-12-11 the client answered almost every open question (all but question 12, dates and price), and the project owner decided KI-05, KI-06, code signing and the TriVista Labs contact details. Five answers changed the program the same day (below, schema version 5). The speed work (P8-M6b, P8-M6c; schema version 3) and the UI fixes (P9-UI2) are accepted. The handover documents are written (P9-DOC1). On the final tree all automated tests pass, the built program passes its self-test, and the installer is built. It has not been installed on a clean computer, it is unsigned, and other client questions are still open (see "Blockers"), so **this is not a release**. Verification level reached: **packaged**. On 2026-12-09 the project owner answered PC-25, PC-27, PC-30 and PC-31; on 2026-12-10 the client's request for a discount on the final price replaced the PC-27 answer, and the `appId` was made final. On 2026-12-10 the client also asked for equipment sets with a price typed by the owner (PC-32), built on 2026-12-11 with schema version 4. The code and documents follow the answers (below).

## Next recommended action

0. **Google Drive (new, 2026-12-16):** the project owner registers the program at Google and puts `google-oauth.json` in the project folder (`docs/handover/GOOGLE_DRIVE_SETUP.md`), tests with a test Gmail (M-15), then builds a new installer. The installer of 2026-12-11 has no Google Drive.
1. Project owner: agree question 12 (delivery date, training dates, price for the added features) with the client, collect the client's lists and files (Part B table of `docs/CLIENT_CONFIRMATIONS.md`: items, quantities, prices, replacement prices, low-stock numbers, menu, logo, business details, a sample bill), and add the support hours and response times to `docs/handover/HANDOVER_REPORT.md`.
2. Code signing: decided "later" by the project owner (2026-12-11). Until then Windows shows an unknown-publisher warning at install (M-14).
3. On a clean Windows 11 computer (not possible here): M-01, M-02, M-14 (signing warning); M-11 (second Windows account) only if an account is added, because PC-25 says one shared account in `docs/TEST_PLAN.md`, and the self-test of the installed program (`docs/user/INSTALLATION_GUIDE.md` section 6).
4. A person who is not a developer follows `docs/user/USER_GUIDE.md` and `docs/user/BACKUP_AND_RESTORE.md` on that computer, and any step that differs is corrected. A Sinhala reader checks the names on screen and in a PDF (M-05).
5. Optional: a fresh screenshot review of the pages changed by P9-UI2 and on 2026-12-11 (ui-ux-designer).
6. After any code change: `npm test`, `npm run test:e2e`, `npx eslint .`, `npm run dist`, the packaged `--self-test`, and a new checksum in `docs/handover/HANDOVER_REPORT.md` section 3.3.

## Open review findings

Security audit P8-01 and code review P8-02, both 2026-12-09. No critical finding. All fixed on 2026-12-09, each with a test, except M6:

| ID | Severity | Finding | State |
|---|---|---|---|
| M6 | Medium | Speed with five years of records | Fixed by P8-M6b and P8-M6c (below) |
| UI-1 to UI-25 | 3 High, 15 Medium, 7 Low | Independent screenshot review P9-UI1 (below) | Fixed by P9-UI2 and the lead, except KI-05 and KI-06. A fresh screenshot review of the changed pages has not been done |

Fixed: H1 (items all back are not checked again), H2 ("Reduce charge": a credit linked to its charge, `charge_credit` and `credits_id` in `0001_initial.sql`), M1, M2 (lost units found broken stay charged), M3 (price reductions stop at the agreed price), M4, M5 (missing units have no end date), SM-1 (exact structure check of a chosen backup), SM-2 (a restore keeps this computer's backup folder), SL-1 to SL-7, L1 to L5. The rules are in `docs/BUSINESS_RULES.md` section 2.

Speed measurement P8-M6 (2026-12-09), invented 5-year file (7,492 bookings, 75,109 lines, 55 MB), fast laptop, Node, not the packaged program: every save, availability check and report met its target (largest save 131 ms, availability 21 ms, start without Electron 0.7 s, backup 2.8 s with at most 0.1 s of lag). Missed: `invoices:counts` 413 ms against 300. Close: `bookings:list` 251 ms, `customers:list` 180 ms, both twice as slow with 10 years. Cause: `v_booking_operations` is built over all bookings for every single-booking read (26-30 ms), and the stock commitment query scans every line. Not measured: Chromium PDF, Electron start, a slower office computer with antivirus. Scripts and raw results are outside the repository, in the session scratch folder.

Second review P8-R2 (2026-12-09) accepted 18 of 20 fixes and found five follow-ups, all fixed with tests: M-1 a trigger or view named like a statistics table passed the structure check (only the engine's exact statistics tables are left out now); M-2 the text of `schema_migrations` is now pinned by a test, because every backup is compared with it; L-1 a cancelled booking that owes nothing no longer offers a payment; L-2 plates are matched by their food, not their place; L-3 a stale comment in `backup/records.js`. Technical debt it noted: lost units found broken go to the damaged count with no damage record, so they are repaired or written off from the item page only. ADR 0010 now says exactly which ExcelJS packages ship; `electron-builder.yml` leaves out the three that are never loaded, and the self-test builds a workbook (passes in development; to be repeated packaged).

Speed fix P8-M6b (accepted 2026-12-09): migration `0002_operations_per_booking.sql` recreates `v_booking_operations` so that each figure reads only its own booking's rows. Columns and values are unchanged, and `tests/integration/migrations.test.js` compares it with the 0001 view row by row, upgrades a version-1 file, and restores its pre-upgrade backup. Stock commitments, invoice counts and the customers list were also rewritten with identical results. Median times on the invented 5-year file: `invoices:counts` 413 to 27 ms, `bookings:list` 251 to 70 ms, `customers:list` 180 to 1 ms, `bookings:get` 35-61 to 4-17 ms. Over 300 ms at 10 years (15,008 bookings): `invoices:list` 440-490 ms (no index on `related_invoice_id`), `customers:list` with "owes" or sorted by owed 270-340 ms, dashboard 280 ms. These are follow-up P8-M6c.

Speed follow-up P8-M6c (accepted 2026-12-09): migration `0003_invoices_by_related.sql` adds one partial index (no row changes; the schema is at version 3). `todayCounts` and `boardCounts` read the view once. The customers count leaves out the totals join when the list is only sorted by a total. Old and new SQL are compared in `migrations.test.js`, and the upgrade test now runs from version 1 and from version 2. At 10 years: `invoices:list` 440-490 to 51 ms, `dashboard:summary` 276-284 to 154 ms, `dashboard:badges` 285 to 113 ms, customers sorted by owed 320-341 to 179 ms. Still over 300 ms at 10 years only: `customers:list` with the "owes" or "has equipment" filter (about 320 ms; 95-151 ms at 5 years). A faster version needs a second code path and is not planned.

UI fixes P9-UI2 (accepted 2026-12-09, frontend-engineer):
- **Menu:** fits at 1366x728 when it goes compact under 800 px of height; scroll shadows show when it overflows. The business name may use two lines. The backup line is one line, "Backed up 9 Dec, 8:42 PM, checked".
- **Payments footer:** names its figures ("Payments received", "Refunds paid", "Net received") and the dates they cover.
- **Collect back:** tabs run Overdue, Due today, Next 7 days, All out, and the page opens on the most urgent one with rows. Missing & damaged opens on To decide when nothing is missing.
- **Row buttons:** secondary, inside their column.
- **Booking editor:** the date placeholder is "Choose or type a date", and the hint says day first.
- **Wording:** singular counts read "1 booking" and "1 day".
- **Shortages:** one line per date span. The stepper warns on a short step. The shortage banner is shortened on the booking tabs other than Overview.
- **Send-out sheet:** notice when the date is well before the planned one.
- **Other pages:** the costing list no longer opens by itself, calendar chips name the customer, the bookings list splits its status column from 1600 px, sort arrows follow their label, and smaller spacing fixes.

Two changes by the lead:
- The new payments footer cut "LKR 13,909,900.00" at 1366, so the amounts now never wrap and the words may.
- The shared end-to-end check `cutOffAmounts` now measures the text of every amount in a table cell. It found the cut footer when the old code was put back, and passes with the fix.

UI review P9-UI1 (2026-12-09, ui-ux-designer, from 87 screenshots of every page at 1366x728 and 1920x1040 on invented records): the automatic checks found no unnamed button or field, no duplicate id, one heading per page, nothing cut off or scrolling sideways, and no window error. Sinhala names looked right on every page with them (a reader has still not checked). High findings: the menu does not fit at 1366x728, so Accounting, Reports, Backup and Settings sit below the fold; the payments footer shows a large unlabelled net figure covering all dates; "Collect back" opens on "Due today" while overdue items exist. Medium: dashboard overdue tile counts overdue and missing together without saying so; row buttons touch the table edge; date fields show the Windows format "12/12/2026" (ambiguous in Sri Lanka); a shortage shown twice reads as double; the booking stepper shows a green check on a short step; dispatch date and empty-trip states; costing list opens by itself; bookings list shows about 5 rows at 1366 where the spec asks for 9; and smaller layout items. The lead fixed one more finding: the invoice line "Payments received by <issue date>" made a payment taken later that day look lost; it now says "Payments received before this invoice" (layout 1 hash renewed on purpose, before any real invoice). The menu counters now read "Collect back", then "3 to collect", instead of "Collect back3" (test in `overview.spec.js`).

Packaging (2026-12-09):
- `build/icon.ico` is drawn from `src/renderer/assets/app-icon.svg` at 10 sizes from 16 to 256 pixels.
- `build/installer.nsh` makes `%ProgramData%\Lakshitha Catering` and gives the Users group (SID S-1-5-32-545) permission to change it. Without that, a second Windows account could only read the records (ADR 0005).
- The installer adds desktop and Start menu shortcuts and keeps the data on uninstall.
- A trial `electron-builder --win nsis` built `Lakshitha-Catering-Setup-1.0.0.exe` (125 MB, unsigned) with no NSIS error.

Runtime checks on that packaged build:
- **R-1:** started with `--remote-debugging-port`, it exits with code 1 after 0.37 s, and the port never answered in 38 tries.
- **R-2:** the fuses read back as configured (`RunAsNode`, `NODE_OPTIONS` and the inspect arguments off; asar integrity and asar-only on), and DevTools are off when packaged.
- **R-3:** no TCP or UDP endpoint in 20 s of running on invented records (4 processes).
- **R-5:** `npm run audit:prod` found 0 vulnerabilities on 2026-12-09.

The installer itself was not run here, because it installs for the whole machine and needs administrator approval.

Final build (2026-12-11, 11:20), made after the last source change (the client's answers of 2026-12-11 and the P10-R2 fixes):
- `Lakshitha-Catering-Setup-1.0.0.exe`, 125,030,867 bytes, unsigned, SHA-256 `16ef9e4e95d347bccc24b861ceb38b7d3ea65ecf6eca74ddf6406eeff4f8a1bd`. It carries `appId` `trivistalabs.lakshithacatering`. It replaces the 09:57 build (`b31ccc82...`, schema version 4); no build was installed.
- `"dist\win-unpacked\Lakshitha Catering.exe" --self-test`: all 8 checks pass, `"packaged":true`, "database version 5", Excel 7,263 bytes.

Review P10-R2 (2026-12-11, senior-code-reviewer) of the changes for the client's answers: accepted with follow-ups, no Critical or High finding. Fixed by the lead, each with a test:
- **Medium:** units still out on the day they are due counted as back that day, so a same-day send-out could be promised before the collection was recorded. Such units now hold the rest of that day (`availability.js`, and the unit and simulation models). Tests: two PC-20 tests in `availability.test.js`.
- **Medium:** the guides still described "Reduce the price"; corrected by P10-DOC2 (technical-documentation-writer).
- **Low:** one `discountLabel` rule in `src/shared/money.js` now serves both the invoice and the booking page; a stale comment was fixed; a test was added for "Use current prices" with a percentage.
- Left as is (Low): a quotation for a confirmed booking that has a price reduction recorded before 2026-12-11 shows the agreed price without that reduction. No such record exists outside tests.

Review P10-R1 (2026-12-11, senior-code-reviewer) of equipment sets: accepted with follow-ups, no Critical finding. Fixed by the lead, each with a test in `equipment-sets.test.js`:
- **High:** "Use current prices" put a set's new catalogue price on the old contents the draft had copied. Now a set takes the new price only while the catalogue set holds the same items; a changed set keeps its copy and is not counted as a price change (ADR 0011 point 5a). Tests: "F-05: changing or archiving the set...", "a draft takes a set's new price when only the price changed".
- **Medium:** deleting an unused item that is in a set failed with an unexpected error; it is now refused with a message naming sets, and `canDelete` is false. Test: "an unused item that is in a set can be archived but not deleted".
- **Medium:** units added singly to an item that came only from sets took a stale copied price; they now take the current price, then stay agreed (ADR 0011 point 5b). Test: "units added singly to an item that came only from a set take the current price...".
- **Low:** a copy now keeps an archived set, so the save names it; the "already sent" hint says "sets included". Kept as known limits in ADR 0011: errors for an item in two sets point at the first set; the set tables are not in `keyFigures`.
- Added tests the review asked for: amending into a shortage through sets, removing a set whose units were sent, an invoice with a set and a discount.

Review P9-R4 (2026-12-10, senior-code-reviewer) of the discount on the final price: accepted, no Critical or High finding. No path saves a discount larger than the price, without a reason, or changed after confirmation, and no database CHECK error is reachable. Fixed by the lead, each with a test:
- **Medium:** cutting a confirmed booking below its agreed discount was refused with a message that pointed at nothing (the locked panel had no field) and said nothing useful. The refusal stays (allowing it would be new policy); the message now says "With the agreed discount of ..., the price cannot go below .... Keep more items or plates, or cancel the booking and make a new one", and the Discount panel shows it. Tests: the confirmed-discount test in `bookings.test.js` (also checks the refusals saved nothing) and the e2e PC-27 test.
- **Low:** "Use current prices" on a draft whose new prices fall below the discount said only "Some details need attention". It now names the problems. Test: "PC-27: current prices below the discount are refused, and the message says why".
- **Low:** the activity log now names the discount when a draft is first saved and when a booking is confirmed (`discountOf` in `bookings.service.js`).
Noted, not changed: a discount can make the report's "Other" column negative (transport and extras less the discount); the report note says so.
- The installation guide's command (the answer sent to `%TEMP%\self-test-result.txt`) was tried from a batch file: the prompt came back after about a second and the file held the whole answer. A program with windows does not print into the prompt window, so the guide keeps the redirect.

Recovery screen fix (lead, 2026-12-09): when the records folder is refused (synced, network, unusable or unknown), the recovery screen now shows the reason from the main process ("OneDrive, Google Drive or a similar program copies to the internet ...") and does not offer **Restore from a backup**, which would have written into the refused folder. Test: `start.spec.js` "records in a synced folder are refused with the reason, and no restore is offered there (S-06)".

Handover documents P9-DOC1 (accepted 2026-12-09, technical-documentation-writer): `docs/user/INSTALLATION_GUIDE.md`, `docs/user/ADMINISTRATOR_GUIDE.md`, `docs/handover/ACCEPTANCE_CHECKLIST.md`, `docs/handover/GO_LIVE_CHECKLIST.md` (with the provisional PC-30 method in section 6) and `docs/handover/HANDOVER_REPORT.md`. The lead corrected the stale installer lines in the other guides and the traceability file, filled in section 3.3 of the handover report with the final numbers, and brought `USER_GUIDE.md` up to the P9-UI2 wording (Collect back tab order, the payments totals, typing dates day first). Contact details are placeholders for the project owner.

Decisions in the documents P9-DOC2 (accepted 2026-12-10, technical-documentation-writer): the guides, checklists, `CLIENT_CONFIRMATIONS.md`, `SCREENS.md`, `SRS.md`, the traceability, implementation and test plans, `DATABASE_DESIGN.md` and `BUSINESS_RULES.md` follow the PC-25, PC-27, PC-30 and PC-31 answers, and no longer say that changing the `appId` moves the records. The lead checked the cancel texts against `actions.js` and put back the client question on "Reduce the price" (question 18), which the PC-27 answer did not cover.

Review P9-R3 (2026-12-10, senior-code-reviewer) of the PC-27 and PC-31 code: accepted, no Critical or High finding. Every booking path takes the discount the intended way, and the service and the cancel window use one rule. Fixed by the lead, each with a test:
- **Medium:** the cancel window worked out "After cancelling" itself and left out replacement charges and charge credits (F-08 says nothing outside the shared formula computes a balance). The main process now returns `outstandingIfCancelledCents` (`outstandingIfCancelled` in `booking-status.js`), and the window adds only the typed charge and refund. Test: `bookings.test.js` "F-08: the cancel window starts from the balance the booking will have once cancelled" (damage charge, payment and price reduction), and the e2e PC-31 test compares the window's line with the balance after cancelling.
- **Low:** a discount kept from before PC-27 could be more than a lowered total, and the database refused the save with a general error. Now a plain problem is shown (`booking-draft.js`). Test: the PC-27 test in `bookings.test.js`.
- **Low:** with the food taken off after the vegetables were ordered, no charge was possible. The rule now reads the recorded preparation times (Q21 as written). Test: "PC-31: a refused charge changes nothing; ...", which also covers a draft and a trip corrected to nothing.
- A stray comment in `bookings.service.js` was removed.
Technical debt it noted: the old `allowDiscounts` key in saved settings stays, read by nothing. (The discount columns are in use again since 2026-12-10.)

End-to-end test fix (lead, 2026-12-10): "missing records lead to the recovery screen ..." (S-07) expected the newest backup to be a manual one. When the program starts with changes waiting and the daily time passed, it makes a start-up backup, and a manual request made while that one runs returns it instead of making a second copy. The seeded records follow the real clock, so this depended on the time of day. The test now looks for the backup that `backup:run` returned. No program change.

## Completed modules

Built, read by the lead and covered by automated tests.

| Module | Evidence |
|---|---|
| Schema, migration runner, integrity checks | Used by every integration test |
| Settings, operators, categories, rental items, availability | `items.test.js`, `availability.test.js` |
| Food menu and costing | `menu.test.js`, `pricing.test.js`, `e2e/menu.spec.js` |
| Customers, bookings, shortages and overrides, calendar | `customers.test.js`, `bookings.test.js`, `e2e/bookings.spec.js` |
| Trips, missing, damaged and lost equipment | `rentals.test.js`, `e2e/rentals.spec.js` |
| Payments, refunds, reversals, credits | `payments.test.js`, `e2e/money.spec.js` |
| Invoices: numbering, snapshots, void, revise, supplement | `invoices.test.js`, `e2e/invoices.spec.js` |
| Documents: invoice, dispatch note, reports, PDF, print | `documents*.test.js`. PDF files were read by the lead. No real printer was used |
| Expenses, corrections and reversals | `expenses.test.js`, `e2e/expenses.spec.js` |
| Accounting, 17 reports, Excel | `reports.test.js`, `e2e/overview.spec.js` |
| Alerts, dashboard, activity log | `dashboard.test.js`, `activity.test.js`, `e2e/overview.spec.js` |
| Electron shell, preload, protocol, close flow, notifications | `app-*.test.js`, `preload-contract.test.js` |
| Backup, restore, schedule, retention | `backup.test.js`, `restore.test.js`, `e2e/admin.spec.js` |
| First setup, sign-in, recovery, restore on an empty computer | `app-runtime.test.js`, `e2e/start.spec.js`, `e2e/admin.spec.js` |
| Settings and staff pages | `e2e/admin.spec.js` |
| All business modules together | `simulation.test.js`: three seeds, 400 random steps each, reconciled after every step, including shortages accepted, amendments, cancellations with charges, price and charge reductions |

Development data: `npm run seed:dev` fills an empty `.dev-data` with one invented year, then `npm run dev`.

## Decisions

- **Start empty.** Recovery offers it only when the records are missing or damaged, as the last choice, with a typed confirmation. The old files are moved aside and invoice numbers continue (S-07, F-03).
- **Missing units** with an agreed deadline raise the "missing" alert and no "overdue" alert (Q13).
- **Invoice terms** are required before an invoice is issued, like the address and phone number (Q16, PC-11). Only the logo may come later.
- **Amounts before a charge.** The main process works out a replacement charge (`rentals:chargeQuote`), and staff see it before they confirm (PC-22).
- **Permanent identity (final, chosen by the project owner on 2026-12-10):** `appId` is `trivistalabs.lakshithacatering`, without the earlier `com.` prefix (Windows asks only for "Company.Product" with no spaces). Staff never see it; the visible name is "Lakshitha Catering". Windows uses it to find the installed program for upgrades and uninstall, and for its notifications and taskbar entry (`APP_ID` in `src/main/app/program.js`; `app-program.test.js` checks that it equals `electron-builder.yml`). It does not decide where the records are (`src/main/app/paths.js`). It was changed before any installation (none on the development computer either), so nothing is left under the old ID. **Never change it again:** the next installer would install a second copy beside the first.
- **PC-25, PC-27, PC-30, PC-31 answered** by the project owner on 2026-12-09 (log in `docs/ai/PENDING_CONFIRMATIONS.md`):
  - PC-25, one computer and one shared Windows account: no code change; ADR 0005 accepted; M-11 optional.
  - PC-31, "charge": a cancellation may carry the agreed charge once any equipment was sent out, with food or without, even before preparation. `cancellationMayCharge` in `src/main/domain/booking-status.js` is used by the service and, through `actions.cancelWithCharge`, by the cancel dialog. Tests: two in `bookings.test.js`, one in `e2e/rentals.spec.js`.
  - PC-27, "remove" (2026-12-09) was **replaced on 2026-12-10 by the client's request: "add a discount option in the final price"** (relayed by the project owner with a screenshot of Price & review). A client answer outranks the earlier decision. Built: a Discount panel on Price & review ("Discount amount", and "Reason for the discount" once an amount is typed); `checkDiscount` in `booking-draft.js` (reason needed, never more than the price, fixed after confirmation like every agreed price, so a later lowering is Reduce the price); the IPC fields `discountCents` and `discountReason` (sent every time, no default); the history records discount changes; a copy starts with none; no Settings switch. The kept columns made a migration unnecessary. The invoice line, totals, detail page and reports already handled a discount; the three report notes say "before any discount" again. The seed gives 13 invented food bookings LKR 2,500 off. Tests: two PC-27 tests in `bookings.test.js`, `invoices.test.js`, `documents.test.js`, and the e2e "PC-27: a discount with a reason is taken off the total before confirming, and then stays". Amount only, no percentage: the lead's choice then. **Changed on 2026-12-11 by the client's answer: a percentage too, and no "Reduce the price" (below).**
  - PC-30: the go-live method in `GO_LIVE_CHECKLIST.md` section 6 is approved as written.
- **Equipment sets (PC-32, ADR 0011), asked for by the client on 2026-12-10:** "add a option to make their own Sets and in the new booking equipment part also available those created sets"; the price: "price also dicided by the owner, make a input field for it". Built:
  - Migration 0004 (schema version 4): `equipment_sets`, `equipment_set_items`, the booking copies `booking_sets` and `booking_set_items`, and `booking_items.set_qty`. No existing row changes.
  - Stock, trips and losses stay per item: a set's units join the item's one line. An item line charges only its units booked singly; a set line charges sets x the agreed set price. A lost or damaged unit from a set is charged at its item's replacement price.
  - A booking keeps the set as it was added (F-05). The set price is fixed at confirmation; the number of sets may change, not below what was sent.
  - Screens: "Equipment sets" under Equipment (list, Add/Edit dialog with the owner's price and the items), "Add equipment set" in the booking's Equipment step, sets on Price & review, the booking page and the invoice (one line; since the client's answer of 2026-12-11, the name only). The Equipment rented report gains "Units in sets".
  - The upgrade test makes version 1 to 3 files with this program's services by adding the 0004 objects only while the records are written, then removing them; the schema text is checked to be exactly the older one.
  - The seed has two invented sets. Question 21 was answered on 2026-12-11: "set name. yes".

- **The client's answers of 2026-12-11** (relayed by the project owner; log in `docs/ai/PENDING_CONFIRMATIONS.md`, answer lines in `docs/CLIENT_CONFIRMATIONS.md`). Kept as built: PC-04, PC-05, PC-09 (food-item cost only), PC-13, PC-14, PC-15 (no sign-ins; the owner is the only user), PC-16 (Google Drive), PC-17, PC-18, PC-19, PC-21 (staff keep confirming), PC-22 (Lakshitha Catering keeps a paid-for damaged item), PC-23, PC-24, PC-26 (no password on backups, KI-03 closed). Changed:
  - **PC-20, same-day reuse.** Equipment that comes back on a day may go out that day. `availability.js` now works in half days: a booking holds its units from the second half of its first day to the morning of its last; a one-day booking holds its day, sent or not. A day's figure is what can go out on it. The unit brute-force model and the simulation's own count follow the same rule; `rangesOverlap` (unused) was removed.
  - **PC-27, discount.** A percentage (bookings.discount_bp, migration 0005 by database-engineer, schema version 5) besides an amount. A draft's percentage follows the price; at confirmation the amount is fixed. The invoice says "Discount 10%" while the amount is still that share. **"Reduce the price" is removed** (operation `payments:credit`, the refund's "the price is lower now" choice, the menu item and button); price reductions recorded before stay counted. "Reduce charge" on a loss stays.
  - **PC-29, quotation.** "Quotation (print or PDF)" on a draft or confirmed booking: the invoice layout with title "Quotation", the agreed lines and total, no number, no payments, nothing recorded.
  - **PC-32, question 21.** A set prints as its name only, without its contents; its price stays fixed at confirmation (as built).
- **Project owner decisions of 2026-12-11:** "Use current prices" keeps the old copy of a set whose contents changed (as built); KI-05 built ("14 overdue, 3 missing": a new `overdueMissingUnits` in `dashboard:summary`); KI-06 closed by keeping about 6 rows; code signing later; the TriVista Labs contact details are in the guides and the handover report.

## Known issues

| ID | Severity | Description | Owner |
|---|---|---|---|
| KI-01 | Low | `SCREENS.md` differs from the services in a few places. The services and the built screens are right: portions are whole numbers; a draft needs a customer, event name and date; payments cannot be dated ahead; an expense needs a payment method; there is no second USB folder setting and no switch for backups after changes | Lead |
| KI-03 | Closed | Backups are not encrypted. The client chose no password on 2026-12-11 (PC-26); the guides recommend a Windows password and two-step sign-in on the Google account | Client decision, closed |
| KI-04 | Low | The Windows 11 print window ignores a chosen printer, so Settings offers none. The office printer must be set to A4 | Handover note |
| KI-05 | Closed | Fixed 2026-12-11: the tile shows the units still to collect, and the missing ones apart ("units overdue, 3 missing, from 2 bookings"). Test: `dashboard.test.js` "KI-05" | Lead |
| KI-06 | Closed | The project owner kept about 6 rows at 1366x728 on 2026-12-11; `SCREENS.md` section 5 now says so | Project owner decision |

## Blockers and pending client confirmations

- PC-25, PC-27, PC-30 and PC-31 are answered (see "Decisions"). PC-30's data (which items are out, open bookings, who owes what) is still collected at go-live.
- The permanent `appId` is decided (see "Decisions").
- **Still open:** question 12 (delivery date, training dates, price for the added features), the client's lists and files (Part B table), and support hours for the handover report. Code signing is decided "later".
- All questions in plain words: `docs/CLIENT_CONFIRMATIONS.md`. Parts B and C (PC-05, PC-15, PC-19, PC-20, PC-23 moved there on 2026-12-09) must be answered before real use. Keep the filled-in copy in `docs/client/`, which Git ignores.
- Requirements review P8-RQ (2026-12-09): 19 of 31 answers met, 6 partly met (Q12 notification on a real Windows, Q16 content, Q17 Sinhala seen by a reader, Q21 now fixed, Q26 installer, Q28 real cloud folder), 5 waiting for the client, 1 not applicable. No built behaviour overrules a client answer after the Q21 fix. Project Description section 3 (seven features) was then checked against the private copy, which stays out of the repository: all seven are built (item categories with quantities and prices, the bill as print or PDF, rental dates, due-today and overdue alerts, unique invoice numbers, owned / out / available stock, accounting with monthly income, costs, profit and unpaid balances). Its "charge follows the period" wording is overruled by Q1 (one price per event). Its handover items (training, the client's logo and details on the bill, a first backup with a tested restore, a short user guide) are in the handover step below.

## Latest test results

2026-12-16, after the Google Drive connection (PC-16, ADR 0012; no schema change), uncommitted working tree on `main`, run by the lead:

- `npm test`: **508 of 508** (17 new in `google-drive.test.js`, one of them a restore from the Drive copy).
- `npm run test:e2e`: **67 of 67**, 1.6 min (3 new in `google-drive.spec.js`).
- `npx eslint .`: clean.
- The real Google servers, reached through the program's own network session with an invalid client ID, refused every call as expected. **A real account was not tested** (M-15).
- No new installer and no independent review of this change yet.

2026-12-11 late morning, after the client's answers (PC-20, PC-27, PC-29, PC-32, KI-05; schema version 5) and the P10-R2 fixes, the final uncommitted working tree on `main`, Windows 11, run by the lead one at a time.

- `npm test`: **491 of 491** (`migrations.test.js` upgrades version 1 to 4 files to 5; new tests for the percentage discount, the quotation, same-day reuse and KI-05).
- `npm run test:e2e`: **64 of 64**, 1.6 min (new: the percentage discount and the quotation in `bookings.spec.js`). An earlier full run failed once in `start.spec.js` (recovery): the start-up backup finished in the same second as the manual one and was listed first. The test now accepts either backup of that run, and passed both alone and in the full run.
- `npx eslint .`: clean.
- `npm run audit:prod`: not run; the npm registry refused the connection (ECONNRESET). No dependency changed.
- Packaged build: `--self-test` 8 of 8, "database version 5" (above).

Earlier the same morning, after equipment sets (PC-32) and the P10-R1 fixes:

- `npm test`: **481 of 481** (15 in `equipment-sets.test.js`; `migrations.test.js` upgrades version 1, 2 and 3 files to 4).
- `npm run test:e2e`: **63 of 63**, 1.5 min (two new in `sets.spec.js`; the 1366x768 menu test now counts 17 links and still needs no scrolling).
- `npx eslint .`: clean.
- `npm run audit:prod`: not run; the npm registry refused the connection three times (ECONNRESET). No dependency changed since the 0-vulnerability run of 2026-12-10.
- Packaged build: `--self-test` 8 of 8, "database version 4".

Earlier results, kept for the record:


2026-12-10 midday, after the discount (PC-27) and the P9-R4 fixes, the final uncommitted working tree on `main`, Windows 11, run by the lead one at a time.

- `npm test`: **465 of 465** (one checks that `APP_ID` equals `electron-builder.yml`; three PC-27 discount tests).
- `npm run test:e2e`: **61 of 61**, 1.4 min (includes the PC-27 discount screen test).
- `npm run audit:prod`: 0 vulnerabilities (rerun 2026-12-10 midday).

Earlier the same morning, after the `appId` change, `npm run test:e2e` gave 60 of 60 in 2.2 min. The first full run, started right after the installer build, had two failures that waited on the screen: `menu.spec.js` "Esc asks before losing what was typed" (the name field read empty; this test also failed once under load on 2026-12-10 morning) and `expenses.spec.js` "the dashboard link opens the record dialog once" (a dialog still open after 7 s). Neither touches the `appId`. Both files then passed alone (12 of 12) and the next full run passed 60 of 60. If either fails again on a quiet computer, look at it as a real timing fault.
- `npx eslint .`: clean (exit code 0), whole project.
- `npm run audit:prod`: 0 vulnerabilities.
- Packaged build: `--self-test` 8 of 8, "database version 3", `"packaged":true`; R-1, R-2, R-3 above.
- BK-05 ("killed during a copy, again and again") killed the backup at fixed times (0.4 to 1.4 s). On 2026-12-10 one backup took about 2.4 s on this computer, so it failed twice. The test now times one backup first and kills at 0.3 to 2.75 times that, so the kills land inside backups at any speed. It then needs one finished backup from the killed program besides the timed one. It passed 3 of 3 alone (22 complete backups checked each time) and in the full run. No program change.
- Not run: installer on a clean computer, a second Windows account, real printer, real USB drive or synced folder, restore on a second physical computer, 125% and 150% scaling, a check by a person who reads Sinhala, Windows notifications on a real desktop, a fresh screenshot review after P9-UI2.

## Uncommitted work

Everything except the first configuration files is uncommitted. The project owner handles all Git operations. It contains no client data. `dist/`, `.dev-data/`, `test-results/` and `docs/client/` are ignored by Git.

Invented-data folders left outside the repository by tests and checks, safe to delete: `lakshitha-*` folders in `%TEMP%`, `%APPDATA%\Lakshitha Harness`, `%TEMP%\lead-self-test-result.txt`, and the session scratch folder (tour pictures, speed files, trial installer copy).
