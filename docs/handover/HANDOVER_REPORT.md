# Handover report: Lakshitha Catering & Event Rental Management System

For the TriVista Labs project owner, who gives it to the client. It says what is delivered, what was checked and how, what was **not** checked, what is still open, and the limits of this first version. It is written from `docs/PROJECT_STATUS.md` as it stood on **9 December 2026 (evening)**. Figures are copied from that file as written.

**Contact and support.** TriVista Labs. Email contact@trivistalabs.lk, phone 0781149001, 35 Edward Ln, Colombo 03, Sri Lanka. [Support hours and response times to be added by the project owner before handover. None are promised in this report.]

**This is not a release.** The installer is built from the final tree and the built program passes its self-test (section 3.3). It is unsigned and has not been installed on any computer. See section 3.

---

## 1. What is delivered

| Item | What it is | State |
|---|---|---|
| The program | Windows desktop program for bookings, rental stock, the food menu and costing, payments, invoices, expenses, reports and backups. English screens and bills. English and Sinhala item and menu names. Works without the internet | Built. Every module and screen is built |
| The installer | `Lakshitha-Catering-Setup-1.0.0.exe`, about 125 MB, per-machine, with Desktop and Start menu shortcuts. Uninstalling keeps the records | Built with no installer error. **Unsigned. Not run on any computer** |
| The source code | In the project repository, which is **public**. It holds no client documents, real customer data, price lists, databases, backups or secrets | Uncommitted in the working tree. The project owner handles Git |
| The guides and checklists | Section 2 | Written. Not yet followed on the office computer |

Final installer file name, checksum and the way it is handed over: [to be added by the project owner when the final installer is built].

---

## 2. The documents

| Document | Reader | Use |
|---|---|---|
| `docs/user/USER_GUIDE.md` | Office staff | Daily work, by task |
| `docs/user/BACKUP_AND_RESTORE.md` | Owner and staff | Backups, the second copy, restore, a new computer, backup problems |
| `docs/user/INSTALLATION_GUIDE.md` | TriVista Labs installer | Installing, first start, the self-test, upgrade, uninstall, a new computer |
| `docs/user/ADMINISTRATOR_GUIDE.md` | Owner and TriVista Labs support | Where the records are, backup settings, sign-in, the recovery code, invoice numbers, messages, what to send for support |
| `docs/handover/ACCEPTANCE_CHECKLIST.md` | Client and TriVista Labs | One row per client answer Q1 to Q31, per feature and per deliverable. Sign-off |
| `docs/handover/GO_LIVE_CHECKLIST.md` | TriVista Labs and owner | What to do before real records are entered |
| `docs/CLIENT_CONFIRMATIONS.md` | Project owner and client | The open questions in plain words, to be filled in at a meeting |
| `docs/REQUIREMENTS_TRACEABILITY.md` | Engineers and project owner | Each answer and feature linked to its code and its tests |
| `docs/TEST_PLAN.md` | Engineers | Test levels, commands, and the manual checks M-01 to M-16 |
| `docs/PROJECT_STATUS.md` | Engineers and project owner | The latest state, findings, decisions and known issues |
| `docs/SRS.md`, `docs/SYSTEM_ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`, `docs/BUSINESS_RULES.md`, `docs/UI_UX_DESIGN.md`, `docs/architecture/decisions/` | Engineers | Requirements, design, the database, the business rules and the recorded technical decisions |

The developer documentation is spread over the files in the last row. There is no single developer guide yet. [The project owner should decide whether one is needed for handover.]

---

## 3. What was checked, and what was not

### 3.1 Verification done

All checks below were run on the development computer (Windows 11), on invented records, by the lead and by independent reviewers, as recorded in `docs/PROJECT_STATUS.md`.

**Automated tests**

- `npm test` (unit and integration tests, each on its own temporary database): **491 of 491** on the final tree (2026-12-11, after the PC-31 change, the final `appId`, the discount on the final price (PC-27, review P9-R4), the equipment sets the client asked for (PC-32, ADR 0011, review P10-R1), and the client's answers of 2026-12-11: same-day reuse, percentage discount, quotation, no "Reduce the price" (review P10-R2)).
- End-to-end tests (`npm run test:e2e`, the real program in a window, Playwright): **64 of 64** on the final tree.
- `--self-test` on the **built** program (`dist\win-unpacked`, the files the installer copies): all 8 checks pass, `"packaged":true`, "database version 5", Excel 7,263 bytes.
- `npx eslint .`: clean over the whole project.
- The timing test BK-05 (a backup killed during a copy, again and again) used fixed kill times and failed on a slower day. It now times one backup first and kills at fractions of that time, so it works at any speed. It passed 3 of 3 alone and in the full run. No program change.
- Independent review P9-R3 (2026-12-10) of the PC-27 and PC-31 code: no Critical or High finding. Its Medium finding (the cancel window's "After cancelling" line left out replacement charges and charge credits) and its Low findings were fixed with tests.
- Whole-system simulation (`simulation.test.js`): three seeds, 400 random steps each, reconciled after every step, including shortages accepted, amendments, cancellations with charges, price and charge reductions.
- Deliberate-defect checks reported by the lead and the backup engineer: 21 of 21 and 10 of 10 defects caught. The scripts are not kept, so this cannot be repeated from the repository (`docs/TEST_PLAN.md`).

**Reviews**

- Security audit P8-01 and code review P8-02 (2026-12-09): no critical finding. All findings fixed on 2026-12-09, each with a test, except M6 (speed), which is covered below.
- Second review P8-R2 (2026-12-09): accepted 18 of 20 fixes and found five follow-ups, all fixed with tests.
- Requirements review P8-RQ (2026-12-09): 19 of 31 answers met, 6 partly met (Q12 notification on a real Windows, Q16 content, Q17 Sinhala seen by a reader, Q21 now fixed, Q26 installer, Q28 real cloud folder), 5 waiting for the client, 1 not applicable. No built behaviour overrules a client answer after the Q21 fix. The seven features of Project Description section 3 are all built.
- UI review P9-UI1 (2026-12-09, from 87 screenshots of every page at 1366x728 and 1920x1040 on invented records): the automatic checks found no unnamed button or field, no duplicate id, one heading per page, nothing cut off or scrolling sideways, and no window error. Its findings (3 High, 15 Medium, 7 Low) were fixed by P9-UI2 and the lead, except two Low ones kept as known issues KI-05 and KI-06 (section 5). The lead also fixed the invoice wording and an amount cut off in the new payments footer, and one finding was checked and found to be no defect. **No fresh screenshot review of the changed pages has been done.** The end-to-end tests check the main pages of every module for cut-off amounts and sideways scrolling; the invoice, rentals, menu, costing, expenses, backup and settings pages are checked at both office sizes.

**Runtime checks on the packaged trial build** (`docs/PROJECT_STATUS.md`, "Packaging")

- **R-1:** started with `--remote-debugging-port`, it exits with code 1 after 0.37 s, and the port never answered in 38 tries.
- **R-2:** the fuses read back as configured (`RunAsNode`, `NODE_OPTIONS` and the inspect arguments off; asar integrity and asar-only on), and DevTools are off when packaged.
- **R-3:** no TCP or UDP endpoint in 20 s of running on invented records (4 processes).
- **R-5:** `npm run audit:prod` found 0 vulnerabilities on 2026-12-09.

**Speed measurement P8-M6** (2026-12-09), invented 5-year file (7,492 bookings, 75,109 lines, 55 MB), fast laptop, Node, **not the packaged program**: every save, availability check and report met its target (largest save 131 ms, availability 21 ms, start without Electron 0.7 s, backup 2.8 s with at most 0.1 s of lag). Missed: `invoices:counts` 413 ms against 300. Close: `bookings:list` 251 ms, `customers:list` 180 ms, both twice as slow with 10 years.

**Speed fix P8-M6b** (accepted 2026-12-09): median times on the invented 5-year file: `invoices:counts` 413 to 27 ms, `bookings:list` 251 to 70 ms, `customers:list` 180 to 1 ms, `bookings:get` 35-61 to 4-17 ms. Over 300 ms at 10 years (15,008 bookings): `invoices:list` 440-490 ms (no index on `related_invoice_id`), `customers:list` with "owes" or sorted by owed 270-340 ms, dashboard 280 ms. These are follow-up P8-M6c.

**Speed follow-up P8-M6c** (accepted 2026-12-09): migration `0003` adds one index and no row changes, so the records are at version 3. At 10 years: `invoices:list` 440-490 to 51 ms, dashboard 276-284 to 154 ms, menu counters 285 to 113 ms, customers sorted by owed 320-341 to 179 ms. Still about 320 ms at 10 years only: the customers list with the "owes" or "has equipment" filter (95-151 ms at 5 years). Accepted as it is.

Scripts and raw results for the speed measurements are outside the repository, in a session scratch folder.

### 3.2 Verification NOT done

None of these is verified. Do not present them as checked.

| Not done | Why it matters | Manual check |
|---|---|---|
| The installer run on a **clean Windows 11 computer**, with no development tools | Level 3 of the deployment skill. Shortcuts, the records folder, the permission for other accounts, upgrade, uninstall and reinstall are all unproven | M-01, M-02 |
| A **second Windows account** saving into the shared records folder | Optional now: PC-25 says one shared account. The installer gives the Users group permission in case an account is added later. This has not been seen working | M-11 |
| A **real printer**, A4 paper and real PDF pages | Printing was tested with stand-ins. PDF files were read by the lead only | M-03, M-04 |
| A **real USB drive** and a **real OneDrive or Google Drive folder** | The second backup copy was tested with ordinary folders on one computer | M-07, M-08 |
| A **restore on a second physical computer** | Required by the System Requirements (SR 7). Tests used two folders on one computer | M-09 |
| **125% and 150% scaling** | Only 1366x728 and 1920x1040 were looked at | M-10 |
| A **person who reads Sinhala** | Sinhala looked right in screenshots and is stored and searched correctly in tests. No reader has judged the letter shapes | M-05 |
| **Code signing** | No certificate decision. The installer is unsigned, so Windows SmartScreen will warn. The steps for the person installing are in the installation guide | M-14 |
| Real **Windows notifications** | Tested with a stand-in for Windows | M-06 |
| The **packaged** program's speed, Chromium PDF, Electron start time, and a slower office computer with a virus checker | Speed figures above are from Node on a fast laptop | |
| A power cut during a write | Killing the process is not a power cut. The database setting `synchronous = FULL` is the protection | M-13 |
| The program with the network off, start to finish | Parts only are tested | M-12 |
| The `--self-test` of the **installed** program | It passed on the built files (3.3), not after an installation | M-01 |
| A fresh screenshot review after the UI fixes | The fixes are covered by end-to-end tests, not looked at again by a designer | |
| The guides followed by a person who is not a developer | They were written from the code and tests | |

### 3.3 Final test-run numbers

Run by the lead on the development computer (Windows 11), on the final uncommitted tree, one run at a time.

| Check | Command | Date | Result |
|---|---|---|---|
| Unit and integration tests | `npm test` | 2026-12-11 | **491 of 491** |
| End-to-end tests | `npm run test:e2e` | 2026-12-11 | **64 of 64**, 1.6 min |
| Lint | `npx eslint .` | 2026-12-11 | Clean, exit code 0 |
| Runtime dependencies audit | `npm run audit:prod` | 2026-12-10 | 0 vulnerabilities. Not rerun on 2026-12-11: the registry refused the connection (ECONNRESET) each time; no dependency changed since |
| Unpacked build | made by `npm run dist` (the same step as `npm run pack`) | 2026-12-11 | `dist\win-unpacked`, no source file newer than the build |
| Self-test on the unpacked build | `"dist\win-unpacked\Lakshitha Catering.exe" --self-test` | 2026-12-11 | `ok`: true, `packaged`: true, checks: 8 of 8, database version: 5 |
| Installer | `npm run dist` | 2026-12-11 | `Lakshitha-Catering-Setup-1.0.0.exe`, 125,030,867 bytes, unsigned, SHA-256 `16ef9e4e95d347bccc24b861ceb38b7d3ea65ecf6eca74ddf6406eeff4f8a1bd` |
| Verification level reached (build / packaged / installed / client accepted) | | | **Packaged.** Not installed, not accepted by the client |

The installer above is a trial build. It carries the final `appId`. It must be built again if anything changes, including signing, and its checksum will then differ.

---

## 4. Open client confirmations

Apart from the answers listed below as given by the client on 2026-12-11, nothing here has been confirmed by the client. Each open item has a safe provisional choice built in. The register is `docs/ai/PENDING_CONFIRMATIONS.md`. The questions in plain words are in `docs/CLIENT_CONFIRMATIONS.md`. The resolution log there is empty.

**Answered by the project owner on 2026-12-09** (log in `docs/ai/PENDING_CONFIRMATIONS.md`)

- **PC-25:** one computer, one shared Windows account. Nothing changes in the program; ADR 0005 is accepted. The second-account check M-11 is optional.
- **PC-31:** "charge". Once any equipment was sent out, a cancellation may carry the charge agreed with the customer, with food or without, even before food preparation starts. Before that, nothing is owed (Q21). Staff type the amount; the program never adds one.
- **PC-27:** first "remove" (project owner, 2026-12-09), then **replaced by the client's request on 2026-12-10: a discount option in the final price.** Staff type an amount (or, since 2026-12-11, a percentage) and a reason on Price & review; it comes off the total, never below zero, and shows on the invoice. It stays once the booking is confirmed. The client's later answer is below.
- **PC-30:** the go-live method in `GO_LIVE_CHECKLIST.md` section 6 is approved as written. The data itself is collected at go-live.

**Answered by the client on 2026-12-11** (recorded in `docs/CLIENT_CONFIRMATIONS.md`, passed on by the project owner; built and tested)

- **PC-20, same-day reuse:** equipment that comes back on a day may go out again that day. A booking holds its units from the second half of its first day to the morning of its last day. A booking that ends on the 10th and one that starts on the 10th do not overlap; two that end on the same day do.
- **PC-27, discount:** a percentage (0.01 to 100, up to two decimals) can be typed instead of an amount. It follows the price while the booking is a draft; at confirmation the amount is fixed. The client also said "no need reduce the price just discount", so **"Reduce the price" was removed** (menu item, button, the refund's "price is lower" choice). A refund never lowers the price. Reductions recorded before that date still count. "Reduce charge" on a replacement or cancellation charge stays. Stored as `bookings.discount_bp` (schema version 5, migration 0005).
- **PC-29, quotation:** a draft or confirmed booking can print or save a quotation (More, **Quotation (print or PDF)**). It is not an invoice and records nothing.
- **PC-32, equipment sets on the invoice:** only the set name, the number of sets, the price and the amount are printed, not the contents.

**Also before real use** (register column "Before deploy: Yes"): PC-01 to PC-08, PC-10 to PC-24 except PC-20, which the client answered (this includes PC-16 and PC-17), PC-26 and PC-28 (see `GO_LIVE_CHECKLIST.md`, section 1, for the list with their provisional choices).

**Not needed before use:** PC-09 (ingredient costing, not built). PC-29 (quotations) is built since 2026-12-11.

Answers not yet received as data, not as decisions: the list of rental items, the quantities, the prices and replacement prices, the food menu and its prices and costs, the logo, the business address, phone and terms, and a sample of the current bill.

---

## 5. Known issues

From `docs/PROJECT_STATUS.md`, "Known issues":

| ID | Severity | Description |
|---|---|---|
| KI-01 | Low | `SCREENS.md` differs from the services in a few places. The services and the built screens are right: portions are whole numbers; a draft needs a customer, event name and date; payments cannot be dated ahead; an expense needs a payment method; there is no second USB folder setting and no switch for backups after changes |
| KI-03 | Closed | Backups are not encrypted. The client chose no password on 2026-12-11 (PC-26); a Windows password and two-step sign-in on the Google account are recommended |
| KI-04 | Low | The Windows 11 print window ignores a chosen printer, so Settings offers none. The office printer must be set to A4 |
| KI-05 | Closed | Fixed on 2026-12-11: the dashboard "Overdue equipment" tile shows the units still to collect and the missing ones apart ("units overdue, 3 missing, from 2 bookings") |
| KI-06 | Closed | At 1366x728 the bookings list shows about 6 rows. The project owner kept this on 2026-12-11, and the screen design now says so |

**Accepted since the first draft of this report:** P8-M6c (speed, section 3.1) and P9-UI2 (the UI review fixes: the menu fits at 1366x728, the payments footer names its figures and dates, **Collect back** opens on the most urgent list, date fields ask for the day first, row buttons sit inside their column). `USER_GUIDE.md` was then brought up to the new wording by the lead, by reading the screens' code, not by following the guide on a computer.

**Technical debt** (P8-R2): lost units found broken go to the damaged count with no damage record, so they are repaired or written off from the item page only.

**Decided**

- `appId` is `trivistalabs.lakshithacatering`, chosen by the project owner on 2026-12-10 before any installation. Staff never see it; Windows uses it to find the installed program for upgrades and uninstall, and for its notifications. It does not decide where the records are. **It must never change:** the next installer would put a second copy beside the first. A test checks that the program and the installer settings carry the same value.

---

## 6. What the client must provide

- Answers to the open questions in section 4.
- The list of rental items in groups, quantities owned, rental price for one event, and the replacement price of each (PC-01 to PC-04).
- The food menu in English and Sinhala, selling prices and costs (PC-06 to PC-08).
- The logo, business address, phone number, and the terms and conditions text (PC-10, PC-11), and a sample of the current bill (PC-12).
- On go-live day: which equipment is out, which bookings are open, who has paid and who owes, and the last invoice number given (PC-30).
- An administrator's approval for the install, once. The staff share one Windows account (PC-25).
- A OneDrive or Google Drive account with space, or a USB drive, for the second copy of backups (PC-16).
- A printer that takes A4, set as the Windows default.
- A person who reads Sinhala, to check names on screen and on paper.
- Time for training and for the acceptance checklist.

---

## 7. Support and maintenance

- Contact, hours and response times: [to be added by the project owner]. No guarantee is given in this report.
- What to send when something goes wrong: `docs/user/ADMINISTRATOR_GUIDE.md`, section 9. The program writes technical logs to `C:\ProgramData\Lakshitha Catering\logs` (at most 5 files of 1 MB). They are built not to hold customer details.
- No automatic update service. An upgrade is a newer installer, run by hand. The program makes a safety copy of the records before it upgrades them, and an older program refuses records made by a newer one.
- Warranty, fees and a maintenance period: [to be agreed by the project owner and the client. Not decided in the project documents.]
- The commercial terms for the features added after the first plan (menu costing, accounting records, backup copies, several trips, Sinhala names) are open (PC-28).

---

## 8. Limits of this first version

From the client's answers and `docs/ai/PROJECT_CONTEXT.md`, section 7. These are not built, by design or because they were not asked for:

- One Windows computer. No second computer working on the same records, no online access, no mobile app.
- No SMS or WhatsApp messages. Backups can be saved straight into the owner's Google Drive (since 2026-12-16, ADR 0012; not yet tested with a real Google account, M-15). For OneDrive the program copies into a folder, and the OneDrive program sends the files (the program cannot see whether that finished).
- No tax or VAT, no payroll, no double-entry or statutory accounting. The accounting pages are payments received, expenses, a cash book, a monthly summary and what customers owe, with Excel and PDF files. The program says they are not an audited profit and loss statement.
- No costing from ingredients or recipes. Only a cost for each food item (PC-09).
- No security deposits (Q20). No charge by the day or late fees (Q4, Q5). Expenses are not linked to events (Q24).
- Quotations can be printed or saved as a PDF (PC-29), but the program does not send them to the customer.
- No Tamil. English interface and bills.
- A discount is an amount in rupees or a percentage, given before confirmation, and fixed at confirmation (PC-27). A confirmed booking's price cannot be lowered afterwards, except that a replacement or cancellation charge can be reduced with "Reduce charge".
- No import of the item list. Items are typed in (Q2).
- No separate roles. Every staff member may do everything, and a staff name is a label, not proof of identity, unless passwords are switched on (PC-15, PC-19). Passwords do not protect the files from someone who can open Windows.
- Backups are not encrypted (PC-26).
- The program cannot choose a printer (KI-04).
- Posted money records are reversed or corrected, never edited or deleted. Issued invoices never change.
- No automatic charge for missing, damaged or cancelled items. Staff confirm every charge.
- The records are kept in one machine-wide folder, and only one Windows account can have the program open at a time (ADR 0005, provisional).

---

## 9. Sign-off

| | Name | Signature | Date |
|---|---|---|---|
| Project owner, TriVista Labs | | | |
| Client, Lakshitha Catering Service | | | |
