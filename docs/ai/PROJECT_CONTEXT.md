# Project Context

Source-grounded reference for every agent and skill. It records what the client said, what the documents say, and what is still open. It is not a specification of how to build.

- Invariants derived from this file: [BUSINESS_INVARIANTS.md](BUSINESS_INVARIANTS.md)
- Open questions (`PC-nn`): [PENDING_CONFIRMATIONS.md](PENDING_CONFIRMATIONS.md)

## 1. Identity

| | |
|---|---|
| System | Lakshitha Catering & Event Rental Management System |
| Client | Lakshitha Catering Service (sells food; rents out catering equipment) |
| Developer | TriVista Labs |
| Platform | One Windows 11 office computer, 2-3 staff, offline (Q26, Q27) |
| Locale | LKR, Asia/Colombo, English interface and bills, English and Sinhala item and menu names (Q17) |
| Target | "end of january" (Q30). The year is not stated; January 2027 is inferred from document dates. |

## 2. Sources

| Code | Document | SHA-256 (first 16) |
|---|---|---|
| CQ | `Client_Questions_Fillable.pdf`, 33 form fields, all filled | `e8a738bc7796d6b1` |
| SR | `System_Requirements_and_Tech_Stack.pdf`, 5 pages | `560c396873383a1d` |
| PD | `Project_Description.pdf`, 3 pages | `50917ad785343393` |

The PDFs are **not in this repository**. It is public on GitHub, so the project owner holds the documents and decides whether to place them in `docs/client/`. This file carries the content agents need.

The questionnaire is an AcroForm PDF saved as an incremental update: the first revision has empty fields and the second has the answers. A tool that reads only the first revision reports a blank form. Use the extractor in the `requirements-engineering` skill.

**Precedence** when sources disagree: 1. explicit client answers (CQ), 2. SR, 3. PD, 4. approved technical decisions, 5. documented assumptions.

## 3. Client answers (verbatim) and what they establish

"Establishes" contains only what the answer supports. Anything further is in section 6 or in a `PC` item.

| Q | Topic | Answer, verbatim | Establishes | Open |
|---|---|---|---|---|
| 1 | Item types | We are a catering Company, we sell food and rent out buffet sets plates wash basins cups etc | Two business lines: food sales and equipment rental | PC-01 |
| 2 | Item list with quantities and prices | yes | The client will supply a list; none received | PC-01, PC-02, PC-03 |
| 3 | Low-stock warning | yes | Warning wanted | PC-05 |
| 4 | Charging basis | fixed price for the whole event | Rent is per event, never per day | |
| 5 | Usual duration, extra days | 2-6 days no extra charge | No charge for extra days | PC-20 |
| 6 | Order details | name, phone number, address, event, time needed, transport | Required order fields | PC-23 |
| 7 | Food pricing | price per each food items, prices differ on the food items included in per plate | Price per food item; plate price depends on composition | PC-06, PC-07 |
| 8 | Invoice numbering | that would be fine | `INV-0001`, `INV-0002`, ... | PC-24 |
| 9 | Two customers, same items | end user of the system would be me so i would be able to negotiate with the customer of that matter | A person decides; the system must not refuse outright | PC-19 |
| 10 | When to reserve | customer says yes | Reserve at confirmation, not at quote or advance | PC-29 |
| 11 | Several trips | yes sometimes | Multi-trip dispatch and return | |
| 12 | Return reminders | remind to me or boss | Reminders wanted for the respondent and the boss | PC-13 |
| 13 | Unreturned items | when the collection of the items happen in the second trip,they should pay or return in next day | Pay or return by the next day | PC-21 |
| 14 | Broken or lost | charging full price per item | Full item price charged | PC-04, PC-22 |
| 15 | Sample bill | yes | Will be supplied; not received | PC-12 |
| 16 | Bill contents | your logo, business name, address, phone number, terms and conditions | These five elements. Bank details, VAT number and signature were offered and not chosen | PC-10, PC-11 |
| 17 | Bill language | english if okay for the bill but the menu items should be able add in both languages | English bill; menu names in English and Sinhala | |
| 18 | Advance | it differs no criteria most of the time we take no advanced payment | Advance optional, no formula | |
| 19 | Instalments | keep the record | Record every payment | |
| 20 | Security deposit | no | No refundable deposits | |
| 21 | Cancellation | if the customer cancel before the vegetable ordering and cooking no payment needed | Nothing payable before that point; silent on after. PC-31 (answered 2026-12-09): once equipment was sent out, a charge may be recorded even before preparation | PC-14, PC-31 |
| 22 | Payment methods | cash, bank, cheque | Exactly three methods | |
| 23 | Cost types | raw material, vegetables, fish, chicken,transport, staff pay, repairs, electricity, other costs | Nine starting expense categories | |
| 24 | Link costs to events? | let it be general business cost | Expenses are not linked to events | |
| 25 | Monthly summary enough? | that would be enough and i need accouniting records too | Income, costs, profit, receivables, plus accounting records | PC-18 |
| 26 | Computer | windows 11 | Windows 11 | PC-25 |
| 27 | Users | office computer 2-3 people use it | One shared computer. PC-25 (answered 2026-12-09): one shared Windows account | PC-15, PC-25 |
| 28 | Backup | every day backup needed it needs to update continuously to the cloud | Daily backup and a continuously updated cloud copy | PC-16, PC-17, PC-26 |
| 29 | Logo and details | yes | Will be supplied; not received | PC-10, PC-11 |
| 30 | Deadline | end of january | Target date | PC-28 |
| 31 | Anything else | i need a costing system for menu, adding cost per each food item | Cost per food item | PC-08, PC-09 |

Other fields: `client_name` = Lakshitha Catering Service; `meeting_date` = 2026/06/12 (day/month order ambiguous).

## 4. Confirmed by SR and PD, not contradicted by the client

- Catering and rental can share one order. Customer records are internal and show order history (SR 4.3).
- Availability conflict shows a warning and the operator decides (SR 4.4, interpreting Q9).
- Each trip records its own quantities; returns cannot exceed dispatch (SR 4.5).
- The bill shows items, rental and food charges, extra charges (transport, damaged or lost), payments and balance (SR 4.6).
- Income in the ledger means **payments received** (SR 4.9). Ledger, monthly summary and unpaid balances export to Excel and PDF.
- Dashboard: today's and upcoming events, items due and overdue, pending payments, monthly income and expenses (SR 4.10).
- Return alerts on the dashboard and as Windows notifications (SR 2).
- Backup after changes (a few minutes later) and daily, to a cloud-synced folder. One-click manual backup and restore, and a restore test before handover (SR 2, 4.11).
- Transactions, no negative stock, unique invoice numbers, delete confirmation, activity log (SR 5).
- Deliverables: installed app, training, branded bill, first backup with tested restore, short user guide (PD 7).

**Stack (SR 2):** Electron, Node.js, SQLite via better-sqlite3, HTML/CSS/JavaScript, Electron print-to-PDF, ExcelJS, electron-builder, bundled Noto Sans Sinhala.

## 5. Conflicts and their resolution

| # | Conflict | Resolution |
|---|---|---|
| C1 | PD 3: "the charge follows the period". Q4, Q5: fixed per event, no extra charge | Fixed per event. Dates drive availability and alerts only |
| C2 | PD 2: prevent the same items being promised twice. Q9: the operator negotiates | Warn, then allow an explicit, recorded override. Physical stock is still a hard limit |
| C3 | PD 4, 6, 9: USB backup, cloud sync excluded. Q28: continuous cloud update | Cloud-synced backup copies are in scope; USB stays as an additional target. The live database is never synced |
| C4 | PD 5 step 4: an advance is recorded for each order. Q18: usually none | Advance optional; no workflow may require it |
| C5 | PD 9 excludes "advanced accounting" and "complex Excel reports". Q25 asks for accounting records | Ledgers, cash book, monthly summary and simple exports are in scope. Double-entry and statutory accounting are not (PC-18) |
| C6 | PD 4 and SR 4.1: "delete" items. SR 5: protect data | Delete only records never used; archive anything referenced by history |
| C7 | SR 4.6: losses are "added to the bill". PD 5: a bill is created early and a "final bill" issued later. Issued invoices must stay reproducible | Answered 2026-12-11 ("do the suitable"): the provisional approach in PC-24 stays |
| C8 | The setup brief calls the decision-maker the "owner". Q9 and Q12 show the respondent ("me") and the "boss" are different people | Answered 2026-12-11: the owner is the only user and does everything (PC-19). Any operator may override, with a reason |

## 6. Engineering decisions, not client statements

Present these as recommendations when speaking to the client: integer-cent money, audit fields on overrides, immutable issued invoices, reversal instead of deletion, five separate status dimensions, inclusive-day availability (a shared return and send day is allowed, PC-20), backup checksums and manifests.

## 7. Scope extensions: do not build without approval

Double-entry or statutory accounting, tax/VAT, ingredient-level recipe costing (PC-09), event-linked expenses (contradicts Q24), per-day rental pricing (contradicts Q4), security deposits (contradicts Q20), late fees (contradicts Q5), multi-computer or online access, mobile app, SMS or WhatsApp, direct cloud API upload, Tamil. (In scope at the client's request: discounts, PC-27, 2026-12-10, with a percentage since 2026-12-11; equipment sets, PC-32; printed and PDF quotations, PC-29, 2026-12-11.)

SR 8 notes that menu costing, accounting records, cloud backup, multi-trip dispatch and Sinhala names were **not in the earlier commercial plan**, so time and price need rechecking with the client (PC-28). They are client-requested; only the commercial terms are open.

## 8. Critical calculations

| Calculation | Owner skill |
|---|---|
| Date-range availability by peak simultaneous demand | `inventory-management` |
| Physical stock per condition, and outstanding quantity per booking line | `rental-operations` |
| Booking total, net received, outstanding balance | `financial-accounting` |
| Plate price, estimated cost, margin, markup | `catering-menu-costing` |
| Invoice numbering and totals | `invoice-generation` |

## 9. Operational risks

| Risk | Why it matters here | Covered by |
|---|---|---|
| Overbooking from a wrong availability sum | Staff lose trust, or an event goes short | `inventory-management` |
| Each Windows account getting its own database | 2-3 staff may have separate logins, splitting the records. Answered: one shared account, and the machine-wide folder covers a second account too | PC-25 (closed) |
| Documents or Desktop redirected into OneDrive | The live database would be synced and may be damaged | `backup-disaster-recovery` |
| Restoring an old backup reissues invoice numbers | Two customers hold the same number | `invoice-generation` |
| Power loss during a write | Money or stock half recorded | `sqlite-database` |
| A single office computer is lost or stolen | Customer and money data lost or exposed | PC-16, PC-26 |
| Go-live with items already out and balances unpaid | Wrong stock and receivables from day one. Method approved 2026-12-09 (`GO_LIVE_CHECKLIST.md` section 6); the data is collected at go-live | PC-30 |

## 10. Required test coverage (SR 7)

Overlapping bookings, multi-trip dispatch and returns, instalments, damaged and lost charges, Sinhala on screen and on the bill, closing and restarting, and restoring a backup **on another computer**. Detail: `testing-quality-assurance`.
