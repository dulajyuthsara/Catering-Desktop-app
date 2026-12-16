# Test Plan

Date: 2026-12-08. Reader: TriVista Labs engineers, and whoever runs the manual checks at handover.

**What this is for.** It says what is tested by machine, how to run it, what no machine on the development computer can test, and the manual checks that cover the gap.

**Based on.** The files in `tests/`, `package.json`, `docs/PROJECT_STATUS.md`, the critical test matrix in `.claude/skills/testing-quality-assurance/references/critical-test-matrix.md` and `docs/ai/QUALITY_GATES.md`. I read the test files and did not run them. Results quoted here are the lead's, from `docs/PROJECT_STATUS.md`. Which test proves which requirement is in `docs/REQUIREMENTS_TRACEABILITY.md`.

## 1. Levels and tools

| Level | Where | Tool | What it uses |
|---|---|---|---|
| Unit | `tests/unit/` | Node's built-in runner (`node --test`) | Pure functions: availability, pricing, money, dates, text, document markup, window and protocol rules, notifications with a stubbed Windows |
| Integration | `tests/integration/` | Same | The real services, real SQLite database and real IPC registry, in a temporary folder per test. Helper: `tests/helpers/test-app.js` (`createTestApp`, `make`, `app.call`, `app.refuses`, `app.reconcile`). Backup tests start real child processes and kill them (`tests/helpers/backup-child.js`) |
| End to end | `tests/e2e/*.spec.js` | Playwright (`@playwright/test` 1.65.2) | The real Electron program with invented records (`tests/e2e/support/seed.js`, `office.js`). Two workers, no retries |
| Reconciliation | inside integration tests | `checkReconciliation` in `src/main/database/integrity.js` | Stock, balances and totals are recomputed from entries and compared |
| Mutation checks | outside the repository | One-time scripts | Reported by the lead and the backup engineer: 21 of 21 and 10 of 10 deliberate defects caught. The scripts are not kept, so this cannot be repeated from the repository |
| Static | whole repository | ESLint | `npm run lint` |

Test data is invented. No test uses a client file or a real person.

## 2. Commands

Run these from the project folder on Windows.

| Command | Runs |
|---|---|
| `npm test` | All unit and integration tests |
| `npm run test:unit` | Unit tests only |
| `npm run test:integration` | Integration tests only |
| `npm run test:e2e` | Playwright tests (`tests/e2e/playwright.config.js`). Results go to `test-results/` |
| `npm run lint` | ESLint |
| `npm run audit:prod` | `npm audit` for production dependencies |
| `npm run pack` | Unpacked Windows build into `dist/` (not a test, but the base of Level 2 in the deployment skill) |
| `npm run dist` | NSIS installer |
| `npm run seed:dev` then `npm run dev` | Invented year of records in `.dev-data`, for looking at screens by hand |

## 3. Latest results

| Run | Result | Source |
|---|---|---|
| `npm test`, 2026-12-08 19:15, uncommitted tree, Windows 11 | 382 run, 382 passed | `docs/PROJECT_STATUS.md`, run by the lead |
| `npx eslint .` | No errors | Same |
| `npm run test:e2e` | **No result known to me.** The status file lists Playwright as not run | Same, written before the e2e files existed |
| Packaged program, PDF, print, installer, second computer, real USB, real synced folder | Not run | Same |

Record each new run in `docs/PROJECT_STATUS.md` with date, command and counts.

## 4. Catalogue of test IDs

IDs come from the skill reference files. Where an ID is in a test title, the file is named. "Not found" means I searched `tests/` and the ID is in no title.

| Prefix | Area | IDs found in tests | Files | Not found |
|---|---|---|---|---|
| AV | Availability by peak simultaneous demand, boundaries, dates | AV-01 to AV-11, AV-13, AV-15 to AV-18 | `unit/availability.test.js`, `unit/shared.test.js` (AV-17, AV-18), `integration/bookings.test.js` (AV-01, AV-09, AV-13, AV-15) | AV-12, AV-14 |
| OV | Shortage override | OV-01 to OV-06 | `integration/bookings.test.js`, `integration/rentals.test.js` (OV-05) | none |
| ST | Stock movements | ST-01, ST-03 to ST-08 | `integration/items.test.js`, `integration/simulation.test.js` (ST-01: three seeds, 300 random steps each, reconciled after each) | ST-02 |
| RL | Trips, loss, recovery, corrections | RL-01 to RL-06 | `integration/rentals.test.js`; RL-01 also in `e2e/rentals.spec.js` | none |
| FN | Balances, refunds, reversals | FN-01 to FN-04 | `integration/payments.test.js`, FN-02 in `integration/bookings.test.js` | FN-05 |
| IN | Invoice numbers and snapshots | IN-01 to IN-06, IN-08, IN-09 | `integration/invoices.test.js`, IN-04 and IN-09 also in `integration/documents.test.js` | IN-07 has no ID in a title. The same case is "RS-06: invoice numbers are never given out twice (F-03)" in `restore.test.js` |
| BK | Backup | BK-01 to BK-09 | `integration/backup.test.js`; BK-09 also in `unit/app-paths.test.js` | none |
| RS | Restore | RS-01 to RS-07 | `integration/restore.test.js`; RS-02 in `integration/app-runtime.test.js` | RS-02 on a **second computer** is manual (M-09) |
| SI | Sinhala (12 cases in the skill) | none by ID | Sinhala is tested under other titles: `unit/shared.test.js` "text (Q17)", `unit/documents-html.test.js`, `integration/menu.test.js`, `integration/expenses.test.js` ("filters and Sinhala search"), `integration/reports.test.js` ("Sinhala names have their own column and a font that can show them") | SI-01 to SI-12 are not mapped. Visual checks are manual (M-05) |

Other test groups, named by what they protect:

| Group | Files | Covers |
|---|---|---|
| Money and dates | `unit/shared.test.js`, `unit/pricing.test.js` | Integer cents, no float, Colombo business dates, plate and booking pricing |
| Booking rules | `integration/bookings.test.js` | Drafts, confirmation, status moves, cancellation, calendar, lists |
| Customers, items, menu, categories | `integration/customers.test.js`, `items.test.js`, `menu.test.js` | Search, duplicates, archive or delete rules, optimistic version checks, bad payloads refused |
| Money records | `integration/payments.test.js`, `expenses.test.js`, `invoices.test.js` | Entries permanent (database refuses update and delete), reversals once, audit entry in the same transaction |
| Reports and Excel | `integration/reports.test.js` | Two months worked out by hand, 17 reports, Excel read back and compared |
| Documents | `integration/documents.test.js`, `unit/documents-*.test.js` | Invoice, dispatch note, report documents, escaping, no cost on customer documents, PDF and print with stubs |
| Alerts and dashboard | `integration/dashboard.test.js`, `unit/app-notifications.test.js` | Return, missing, low-stock alerts, tiles equal reports |
| Program shell | `unit/app-*.test.js`, `integration/app-*.test.js`, `integration/preload-contract.test.js` | Window protections, sender check, protocol, close flow, data folder rules, lock between Windows accounts, startup, upgrade, recovery |
| Backup and restore | `integration/backup.test.js`, `restore.test.js` | Snapshots under load, schedule, kill during copy, damaged archives, retention, restore at each failure point, version rules |
| Renderer helpers | `unit/renderer-*.test.js` | Number, date and money parsing, routes, colour contrast |
| Whole system | `integration/simulation.test.js` | Random office work, every invariant reconciled after each step |
| Screens | `e2e/*.spec.js` (admin, bookings, expenses, invoices, menu, money, overview, rentals) | Screens in the real program, including fit at office screen sizes |

## 5. What cannot be tested on the development computer

| Gap | Why | Covered by |
|---|---|---|
| Clean Windows 11 machine with no Node.js or build tools | The development computer has both | M-01, M-02 |
| Restore on another physical computer (RS-02, SR 7) | Tests use two folders on one computer | M-09 |
| Real printer | Print tests use a stub of Electron's print call | M-03 |
| Real PDF look: pages, repeated table header, long names | Tests check the document and a stubbed PDF call | M-04 |
| A person who reads Sinhala | A machine cannot judge letter shapes | M-05 |
| Windows notifications as the user sees them | Tests stub Windows | M-06 |
| USB or external drive | Tests use folders | M-07 |
| OneDrive or Google Drive folder, and the live-data refusal in a synced folder | Needs the client program and a signed-in account | M-08 |
| Two Windows accounts on one computer (PC-25: the staff share one account, so this is optional) | Tests use two processes | M-11, optional |
| 125% and 150% scaling | Playwright checks sizes, not the Windows scaling setting | M-10 |
| Power cut during a write | Killing the process is not a power cut. The database setting `synchronous = FULL` (`src/main/database/connection.js`) is the protection | M-13, and it stays a stated risk |
| Code signing and the SmartScreen warning | No certificate decision is recorded | M-14 |
| The program with the network off, start to finish | Tests cover parts | M-12 |

## 6. Manual acceptance checklist

Run on the client's computer or a clean Windows 11 machine, with invented data only on a test machine. Fill the last two columns. A step that cannot be done is a failure, not a skip. Screen labels are not copied here because screens are still changing: read the label on the screen and write it in the notes.

| ID | Check | Steps | Pass when | Result | Date, who |
|---|---|---|---|---|---|
| M-01 | First installation | 1. On a Windows 11 machine with no Node.js, Python or Visual Studio, run the installer. 2. Open the program from the desktop shortcut. 3. Complete the first-run setup. 4. Add one item, one customer, one booking and confirm it. 5. Close and open the program | The program starts, the booking is still there, no developer tool was needed | | |
| M-02 | Upgrade, uninstall, reinstall | 1. With the data from M-01, run a newer installer. 2. Check counts of bookings and the last invoice number. 3. Uninstall. 4. Check that the folder `%ProgramData%\Lakshitha Catering` still exists. 5. Reinstall | Counts equal before and after. Data survives uninstall (S-10) | | |
| M-03 | Real printer | 1. Issue an invoice for an invented booking. 2. Print it on the office printer. 3. Print a dispatch note | A4 pages print, nothing is cut off, no cost or profit shows on the invoice | | |
| M-04 | PDF layout | 1. Make a booking with enough lines for three pages and one very long item name. 2. Save the invoice as PDF. 3. Open it in a PDF reader | Table header repeats on each page, page breaks are clean, long names wrap | | |
| M-05 | Sinhala | 1. A Sinhala reader adds an item and a food item with Sinhala names that use joined letters. 2. Look at them in the lists, on a booking, on the invoice PDF, in the dispatch note and in an Excel file. 3. Search by the Sinhala name | Every letter is correct on screen and paper. Search finds it | | |
| M-06 | Windows reminder | 1. Make a booking due back today with equipment out. 2. Wait for the reminder time, or change the time in Settings. 3. Click the notification | A Windows notification appears once. Clicking opens the program. No phone number in the notification text | | |
| M-07 | USB backup and restore | 1. Plug in a USB drive. 2. Make a copy to it from the backup page. 3. Remove and plug in again. 4. Restore from that file | Restore works with no internet. Totals equal the originals | | |
| M-08 | Synced folder | 1. Choose a OneDrive or Google Drive folder as the copy folder. 2. Make a backup. 3. Check the file appears in the provider's web page after sync. 4. Try to start the program with its data in a synced folder (developer only, `--data-dir`) | The copy arrives. The program message does not claim an upload. The program refuses live data in a synced folder (S-06) | | |
| M-15 | Google Drive with a real account | The steps in `docs/handover/GOOGLE_DRIVE_SETUP.md`, section 3, with a test Gmail first. **Not done yet:** it needs the registration at Google (`google-oauth.json`) and a person who signs in |
| M-09 | Restore on another computer (RS-02) | 1. Take a backup on computer A. 2. Install the program on computer B. 3. Choose restore at the first screen. 4. Compare counts, the last invoice number and one issued invoice | Records equal. Invoice numbers continue, not repeat (F-03) | | |
| M-10 | Scaling and size | 1. Set Windows scaling to 125%, then 150%. 2. Use the screen sizes 1366 by 768 and 1920 by 1080. 3. Open each main page and each dialog | Nothing sideways, no amount cut off, buttons reachable | | |
| M-11 | **Optional.** Two Windows accounts (PC-25: one computer, one shared account, answered by the project owner on 2026-12-09, so this is not needed before use. Do it only if a second account is ever added) | 1. Create a second Windows account. 2. Sign in to account 1 and open the program. 3. Switch to account 2 without signing out and open the program | The second account gets the "in use" explanation and cannot open the records. After account 1 closes, account 2 sees the same records and can save a change (the installer gives the Users group permission to change `%ProgramData%\Lakshitha Catering`, `build/installer.nsh`) | | |
| M-12 | Offline | 1. Turn off Wi-Fi and unplug the network cable. 2. Run the journey in the matrix: draft, shortage, override, confirm, two dispatches, two returns with a loss, payments, invoice, completion | Everything works. Backup to a synced folder still copies locally | | |
| M-13 | Power cut | 1. While saving a payment, switch off the computer at the wall (a test machine only). 2. Start it again | The program starts, no half-saved record, the integrity check passes. Record the outcome whatever it is | | |
| M-14 | Signing | 1. Run the installer on a machine that has never seen it. 2. Note the Windows warning, if any | The result is written into the handover report. The installer is not described as signed unless it is | | |
| M-15 | Excel | 1. Export two reports. 2. Open them in Excel | Amounts are numbers, dates are dates, Sinhala names show, totals equal the screen | | |
| M-16 | Keyboard | 1. Without the mouse, take a booking from start to confirm. 2. Open a dialog and close it with Esc | Every control is reachable and focus is visible | | |

## 7. Rules for tests

- A new feature needs a test that names the requirement (`Q`, `PC` or invariant ID) in its title.
- A test with a provisional answer names its `PC` ID, so a changed answer points to the test to change.
- Money or stock changes are tested for: refusal, a repeat of the same request, a failure in the middle, and reconciliation afterwards.
- A test never uses a real client file, and never shares a data folder with another test.
- Do not mark a test passed without running it. Write "not run".
