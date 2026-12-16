# Software Requirements Specification

Date: 2026-12-08. Reader: TriVista Labs engineers and the project owner.

**What this is for.** It lists what the program must do, with an ID and a source for each requirement, so a change can be traced to a client answer.

**Based on.** The client answers Q1 to Q31 and the SR and PD documents as recorded in `docs/ai/PROJECT_CONTEXT.md`, the open points in `docs/ai/PENDING_CONFIRMATIONS.md`, section 35 of `Claude_Code_Master_Development_Prompt.md`, and the code as read on 2026-12-08. The client documents themselves are not in the repository. Which test proves each requirement is in [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md). The rules behind the requirements are in [ai/BUSINESS_INVARIANTS.md](ai/BUSINESS_INVARIANTS.md) and worked through in [BUSINESS_RULES.md](BUSINESS_RULES.md).

**Source codes.** `Qnn` client answer. `SR n` System Requirements document. `PD n` Project Description. `PC-nn` open point with a provisional behaviour (not confirmed). `MP n` master prompt section (our own brief, not the client). `ADR nnnn` approved technical decision. `Eng` engineering decision.

## 1. Purpose

A Windows desktop program for Lakshitha Catering Service. It records bookings for food and for rented equipment, controls equipment stock by date, tracks equipment going out and coming back, records payments and expenses, issues bills, produces accounting records and keeps backups. It holds real money, stock and customer records.

## 2. Users and environment

| Item | Statement | Source |
|---|---|---|
| Users | 2 to 3 office staff, not technical, sharing one computer | Q27 |
| Computer | One Windows 11 office computer | Q26, SR |
| Network | Every core function works with no internet. Internet is needed only by the cloud provider's own program to upload backup copies | SR 2, Q28, MP 4 |
| Currency, time zone | LKR, Asia/Colombo. Business dates are calendar dates | MP 2, S-11 |
| Language | English screens and bills. Item and menu names in English and Sinhala | Q17 |
| Installation | Normal Windows installer, desktop shortcut. The client installs no Node.js, Python or database server | SR 5, PD 7 |
| Data location | One machine-wide folder, never a synced folder. One office computer, one Windows account shared by the staff (answered by the project owner on 2026-12-09) | ADR 0005, PC-25 |
| Technology | Electron, Node.js, SQLite (better-sqlite3), HTML, CSS and JavaScript, ExcelJS, electron-builder, bundled Noto Sans Sinhala | SR 2 |

## 3. Scope

In scope: everything in section 4. Cloud backup means a verified copy placed in a folder that the client's OneDrive or Google Drive program uploads (C3 in PROJECT_CONTEXT section 5), or, since 2026-12-16, saved by the program in the client's own Google Drive (ADR 0012).

### Out of scope

Do not build without the project owner's approval (master prompt section 35 and PROJECT_CONTEXT section 7):

- Public website, online booking portal, customer portal, customer mobile app.
- More than one computer, live synchronisation of records, a cloud database, subscriptions.
- SMS, WhatsApp, online payment gateway, email sending.
- Full double-entry accounting, statutory accounts, tax or VAT filing, payroll.
- Supplier purchasing, raw ingredient stock, full recipes and unit conversion (PC-09).
- Per-day rental price (contradicts Q4), security deposits (Q20), late fees (Q5), expenses linked to events (Q24), Tamil. Quotations are no longer excluded: since 2026-12-11 they can be printed or saved as a PDF (PC-29), but are still not sent from the program.
- Unnecessary AI features. Advanced ERP functions.
- Direct upload to a cloud provider by API.

## 4. Functional requirements

Each row is a requirement. "Class" is Confirmed (the client or SR/PD says it), Provisional (a PC item, built so it is easy to change) or Eng (our decision, needed to meet a confirmed requirement).

### 4.1 Rental items and stock (FR-IT)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-IT-01 | Keep rental items with a unique code, English and Sinhala names, category, description, fixed rental price per event, a separate replacement price, an optional low-stock number | Confirmed | Q1, Q2, Q4, Q14, PC-03, PC-04, PC-05 |
| FR-IT-02 | Staff manage the categories | Confirmed | MP 10, SR 4.1 |
| FR-IT-03 | An item can be archived. It is deleted only if it was never used | Confirmed | C6, SR 4.1 |
| FR-IT-04 | Physical stock is `on_hand`, `damaged` and `out`. It changes only through a recorded stock movement with a reason. No stock count can go below zero | Confirmed | SR 5, I-01, I-02 |
| FR-IT-05 | Warn when units available today fall below the item's number. No number means no warning | Provisional | Q3, PC-05 |
| FR-IT-06 | Search by English or Sinhala name, with or without the joiner letter | Confirmed | Q17 |
| FR-IT-07 | Staff can repair or write off damaged units, and adjust stock after a count | Eng | I-09, MP 10 |

### 4.2 Availability (FR-AV)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-AV-01 | Availability for a period is the pool minus the peak simultaneous demand on any day in it, not the sum of overlapping bookings | Confirmed | SR 4.4, I-05 |
| FR-AV-02 | A unit counts once, as still to send or as out | Confirmed | I-05 |
| FR-AV-03 | Draft bookings reserve nothing. Confirming reserves at once, with or without a payment | Confirmed | Q10, Q18, I-03, I-04 |
| FR-AV-04 | Equipment that comes back on a day may go out again that day. Each day has a morning (returns) and the rest of the day (sends). A booking holds its units from the second half of its first day to the morning of its last day, and a one-day booking holds its day. A booking ending on a day and one starting on it do not overlap; two ending on the same day do. A day's available figure is what can go out that day | Confirmed by the client on 2026-12-11 | CLIENT_CONFIRMATIONS 15, PC-20 |
| FR-AV-05 | Overdue units stay unavailable until they are really returned | Confirmed | I-13 |
| FR-AV-06 | A shortage stops confirmation and shows total, committed, available, requested and short, and which bookings hold the units | Confirmed | Q9, SR 4.4, MP 11 |
| FR-AV-07 | A shortage can be accepted only with a reason. The name, time, reason and figures are saved permanently. The shortage stays visible until it is gone | Provisional (who may do it: PC-19) | Q9, I-06 |
| FR-AV-08 | A shortage that grew after the warning cannot be accepted by the old confirmation | Eng | I-06 |
| FR-AV-09 | A dispatch never sends more than is in store or still to send. No override applies | Confirmed | I-07 |
| FR-AV-10 | A period already over is not checked | Eng | AV-16 |

### 4.3 Food menu and costing (FR-MN)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-MN-01 | Keep food items with code, English and Sinhala names, category, selling price and optional cost for one serving | Confirmed | Q7, Q17, Q31 |
| FR-MN-02 | Build a plate from food items. Plate price is the total of its items. An agreed plate price can replace it, and the total is kept beside it | Provisional | Q7, PC-07 |
| FR-MN-03 | Per plate and for a number of servings, show price, cost, profit, margin and markup. A food item with no cost shows "not set", and no profit is shown | Confirmed / Provisional | Q31, PC-08 |
| FR-MN-04 | Saved plates are copied into a booking and not linked to it | Eng | F-05 |
| FR-MN-05 | Estimated cost is never an expense and never in actual profit | Confirmed | F-10 |
| FR-MN-06 | Ingredient-level costing is not built. Cost is read in one place so it can be replaced later | Provisional | PC-09 |

### 4.4 Customers (FR-CU)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-CU-01 | Keep customers with name, phone (required), second phone, address, email, notes, and show their bookings and balances | Confirmed | Q6, SR 4.3 |
| FR-CU-02 | Search by name, reference or any way of writing the phone number | Confirmed | MP 14 |
| FR-CU-03 | A likely duplicate is shown and never blocks. Several customers may share a phone number | Eng | MP 14 |
| FR-CU-04 | A customer with open work cannot be archived or deleted | Eng | F-06 |

### 4.5 Bookings (FR-BK)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-BK-01 | A booking has catering, rental or both | Confirmed | SR 4.3 |
| FR-BK-02 | Record customer, event name and date, time needed, venue, guests, transport note and charge, instructions | Confirmed | Q6, PC-23 |
| FR-BK-03 | A draft needs a customer, event name and date. Confirming also needs the time, and the days if there is equipment | Eng | Code |
| FR-BK-04 | Rent is quantity times the fixed event price. The number of days never changes it | Confirmed | Q4, Q5, F-02 |
| FR-BK-05 | Lines keep the name, price and cost agreed. Later catalogue changes do not change them | Confirmed | F-05 |
| FR-BK-06 | Optional typed extra charges. An optional discount on the final price: an amount in rupees or a percentage (0.01 to 100, up to two decimals, to the nearest cent, half up), with a reason, never more than the price. A percentage follows the price while the booking is a draft. At confirmation the amount is fixed and stays. A typed agreed price before confirming stays. There is no "Reduce the price" after confirmation (removed on 2026-12-11 at the client's answer: "no need reduce the price just discount"); reductions recorded earlier still count | Confirmed by the client | CLIENT_CONFIRMATIONS 18, PC-27 |
| FR-BK-07 | Status is draft, confirmed, completed or cancelled. Other states are derived: in progress, rental status, catering status, payment status, invoice status | Eng | MP 15, ADR 0004 |
| FR-BK-08 | A confirmed booking can be changed. Units already sent stay on it. Only asking for more is checked again | Eng | OV-06, AV-15 |
| FR-BK-09 | Cancelling a draft or a confirmed booking releases the units still to send. Units out come back only through a return | Confirmed | I-12 |
| FR-BK-10 | Nothing is payable if cancelled before ordering and cooking and before any equipment is sent. After either, staff type the agreed charge (also for equipment-only bookings, and even if everything came back). Money received becomes credit, refunded now or later | Confirmed / Provisional | Q21, PC-14, PC-31 (answered by the project owner on 2026-12-09) |
| FR-BK-11 | Calendar of events, send-outs and collections | Confirmed | MP 15 |
| FR-BK-12 | Booking lists by tab, filter and search. A double click saves once | Eng | ADR 0009 |

### 4.6 Dispatch, returns and incidents (FR-RL)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-RL-01 | Several dispatch trips and several return trips for one booking, each with its own quantities, date, person, vehicle and notes | Confirmed | Q11, SR 4.5 |
| FR-RL-02 | Returned good plus returned damaged plus lost never exceeds sent | Confirmed | SR 4.5, I-08 |
| FR-RL-03 | Equipment goes out only for a confirmed booking | Eng | Code |
| FR-RL-04 | A wrong trip is corrected by a linked correcting trip with a reason. The original stays | Eng | RL-06 |
| FR-RL-05 | On the last collection, units not returned become "missing", with a deadline of the next day (a setting) | Provisional | Q13, PC-21 |
| FR-RL-06 | Missing units stay out until returned or confirmed lost. No date charges anybody | Confirmed | I-10 |
| FR-RL-07 | Damaged or lost units are charged at the full replacement price, once per incident. Staff confirm or waive the charge with a reason, and may reduce a charge in part with a reason ("Reduce charge") | Confirmed / Provisional | Q14, PC-22, F-11 |
| FR-RL-08 | A loss with no replacement price waits until the price is set | Provisional | PC-04 |
| FR-RL-09 | Units found after a charge give a linked credit | Confirmed | I-11, MP 18 |
| FR-RL-10 | Damaged units cannot be rented until repaired or written off | Confirmed | I-09 |
| FR-RL-11 | Printable dispatch note, with no prices | Eng | MP 16 |

### 4.7 Payments (FR-FN)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-FN-01 | Record payments in cash, bank transfer or cheque, with a date, a reference and, for a cheque, number and bank | Confirmed | Q22 |
| FR-FN-02 | An advance is optional. Any number of instalments. Every one is recorded | Confirmed | Q18, Q19 |
| FR-FN-03 | No security deposits | Confirmed | Q20 |
| FR-FN-04 | One formula for every outstanding balance: charges minus credits minus net received. Negative is customer credit | Confirmed | F-08, ADR 0004 |
| FR-FN-05 | Posted entries are never edited or deleted. A mistake is reversed once, with a reason. A refund never reduces the price (since 2026-12-11, PC-27) | Confirmed | F-06 |
| FR-FN-06 | A payment above what is owed needs a decision. Entries cannot be dated ahead | Eng | MP 21 |
| FR-FN-07 | A refund never exceeds the money held. A credit never exceeds the charges | Eng | Code |

### 4.8 Invoices and documents (FR-IN)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-IN-01 | Numbers `INV-0001`, `INV-0002`, ..., unique, given once when issued, never reused, also after a void or a restore | Confirmed | Q8, F-03 |
| FR-IN-02 | English bill with logo, business name, address, phone number and terms. Sinhala names print correctly | Confirmed | Q16, Q17 |
| FR-IN-03 | Preview takes no number. An issued invoice cannot change and prints identically later | Confirmed | F-04, IN-09 |
| FR-IN-04 | Issuing is blocked while the business name, address, phone number or invoice terms are empty | Provisional | PC-11 |
| FR-IN-05 | Revise (void the old, issue a new), void with a reason, or issue a supplementary invoice for a later charge | Provisional | PC-24, ADR 0007 |
| FR-IN-06 | An invoice is never income | Confirmed | F-09, SR 4.9 |
| FR-IN-07 | Customer documents never show cost, margin, profit or internal notes | Confirmed | F-13 |
| FR-IN-08 | Save as PDF and print on A4, from the same document as the preview | Confirmed | SR 2, PD 7 |
| FR-IN-09 | Neutral layout until the client's sample bill arrives | Provisional | Q15, PC-12 |
| FR-IN-10 | A quotation can be printed or saved as a PDF for a draft or confirmed booking: the invoice layout with the title "Quotation", the booking reference, today's date, the agreed lines and a Total. It has no number, payments or balance, and records nothing. It is refused for a cancelled or completed booking, a booking with no lines, and while business details are missing | Confirmed by the client on 2026-12-11 | CLIENT_CONFIRMATIONS 19, PC-29 |
| FR-IN-11 | On an invoice an equipment set shows only its name, the number of sets, the price and the amount, not its contents | Confirmed by the client on 2026-12-11 | CLIENT_CONFIRMATIONS 21, PC-32 |

### 4.9 Expenses (FR-EX)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-EX-01 | Nine starting categories: raw materials, vegetables, fish, chicken, transport, staff pay, repairs, electricity, other. Staff add more | Confirmed | Q23 |
| FR-EX-02 | Expenses are general business costs, not linked to events | Confirmed | Q24 |
| FR-EX-03 | Each has category, description, amount, date, payment method, optional reference | Confirmed / Eng | Q22, MP 23 |
| FR-EX-04 | Corrections and reversals keep the original, need a reason, and are dated in the month they are made. An earlier month does not change | Confirmed | F-06 |

### 4.10 Accounting and reports (FR-AC)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-AC-01 | Income list (payments), expense list, cash book (cash only), monthly summary, what customers owe, refunds and reversals | Provisional | Q25, PC-18 |
| FR-AC-02 | Net cash result = payments received minus refunds minus expenses, by payment date | Confirmed | F-09, SR 4.9 |
| FR-AC-03 | 17 reports with filters. Screen, Excel and PDF show the same rows and totals | Confirmed | Q25, MP 25 |
| FR-AC-04 | Estimated food profit is labelled an estimate. Foods with no cost are counted and left out | Provisional | F-10, PC-08 |
| FR-AC-05 | Excel amounts are numbers and dates are dates. A name is never a formula. Sinhala names have a usable font | Eng | MP 25 |

### 4.11 Dashboard and alerts (FR-DB)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-DB-01 | Dashboard from real records: today and upcoming events, items due and overdue, what is owed, month income and expenses | Confirmed | SR 4.10 |
| FR-DB-02 | Return alerts on the dashboard and as Windows notifications: due soon, due today, overdue, missing, shortage, low stock, backup old | Confirmed / Provisional | Q12, SR 2, PC-13 |
| FR-DB-03 | A notification appears once, never shows a phone number, and missed alerts are worked out again at start | Eng | MP 19 |
| FR-DB-04 | Alerts do not appear while the computer is off or the program is closed | Confirmed | MP 19 |

### 4.12 Backup and restore (FR-BU)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-BU-01 | A daily backup, and one shortly after a change, to a local folder | Confirmed | Q28, SR 2 |
| FR-BU-02 | A verified copy goes to a folder chosen by staff, which the cloud provider's program uploads. The program never says it reached the cloud | Confirmed | Q28, S-08 |
| FR-BU-03 | One-click backup, and a copy to any folder such as a USB drive | Confirmed | SR 4.11 |
| FR-BU-04 | A snapshot is consistent and checked before it is kept. A raw copy of the open database is never used | Confirmed | S-05 |
| FR-BU-05 | A restore checks the file, makes a safety copy first, and leaves the old records usable if it fails | Confirmed | S-09, SR 4.11 |
| FR-BU-06 | Restore works on a new computer from the first screen. Invoice numbers continue | Confirmed | SR 7, F-03 |
| FR-BU-07 | A backup is made before a database upgrade. A newer database is refused | Confirmed | S-04 |
| FR-BU-08 | Retention is a setting. Provisional start: 10 recent, 14 daily, 8 weekly, 12 monthly. The newest checked backup is never removed | Provisional | PC-17 |
| FR-BU-09 | The live database is never in a synced folder. A missing or damaged database is reported, not replaced with an empty one. Starting empty is the last choice, typed to confirm | Confirmed | S-06, S-07 |
| FR-BU-10 | Backups are not encrypted | Provisional | PC-26 |
| FR-BU-11 | Staff type a Gmail address, give permission at Google in the browser, and every new backup is saved in that Google Drive. It is called saved only after Google confirmed the checksum. Without internet the backup on the computer is made and the copy follows | Confirmed | Q28, PC-16 (2026-12-16), ADR 0012 |

### 4.13 Settings, people and audit (FR-SE)

| ID | Requirement | Class | Source |
|---|---|---|---|
| FR-SE-01 | Settings for business details, logo, reminders, low stock, deadlines, backup folder and schedule, invoice numbering (forward only). No printer setting: the Windows print window chooses the printer (KI-04) | Confirmed | MP 29, Q29 |
| FR-SE-02 | First-run setup. A new installation holds no client data except the nine expense categories | Confirmed | MP 33 |
| FR-SE-03 | Staff names for the audit trail. Password sign-in is optional | Provisional | PC-15, ADR 0008 |
| FR-SE-04 | Every important action is in an activity log with before and after, in the same transaction as the action | Confirmed | SR 5, S-03 |
| FR-SE-05 | Only one copy of the program, and one Windows account, can use the records at a time | Provisional | ADR 0005 |

## 5. Non-functional requirements

| ID | Requirement | Source |
|---|---|---|
| NFR-01 | Works offline. No runtime CDN, remote font or remote script | SR 5, S-01, MP 4 |
| NFR-02 | Money is integer cents. No floating point | F-01 |
| NFR-03 | A stock or money operation and its audit entry commit together or not at all | S-03, SR 5 |
| NFR-04 | Business rules are enforced in the main process and, where possible, by the database. The screen is never the only check | MP 6 |
| NFR-05 | Electron protections on: context isolation, sandbox, no Node.js in the page, named and validated IPC calls with a sender check, content security policy, navigation blocked | MP 27, S-02 |
| NFR-06 | Parameterised SQL only. Stored text is escaped in every document | MP 27 |
| NFR-07 | The program and the data are separate. Upgrade and uninstall keep the data | S-10, ADR 0005 |
| NFR-08 | The program survives a crash. After a kill, the operation is complete or absent | MP 31 |
| NFR-09 | Screens usable at 1366 by 768 and 1920 by 1080, and at 125% and 150% Windows scaling | MP 7 |
| NFR-10 | Text meets WCAG contrast. Controls are reachable by keyboard | MP 7 |
| NFR-11 | Error messages say what happened and what to do, in plain words | MP 30 |
| NFR-12 | Long jobs (backup, PDF, export) do not freeze the screen | MP 31 |
| NFR-13 | The repository holds no client data, price list, database or backup | CLAUDE.md |

## 6. Known differences between the sources

- The master prompt (section 20) asks for an invoice record "for each confirmed order". The program issues an invoice only when staff ask (PC-24).
- Q6 lists the customer address as an order detail. The program does not require it (`src/main/ipc/customers.ipc.js`).
- PC-01 offers "import or entry screen" for the item list. Only entry exists.
- The screen specification `docs/design/SCREENS.md` differs from the services in the ways KI-01 of `docs/PROJECT_STATUS.md` lists. The services are right.
