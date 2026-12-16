# Pending Client Confirmations

Nothing here is a confirmed requirement. A provisional approach lets work continue safely and must be easy to change: put it behind a setting or in one named function, and cite the `PC` ID in the code.

- **Blocks dev**: whether engineering must stop until it is answered.
- **Before deploy**: whether the client must approve before real use.

To close an item, record the client's words, the date and the channel in the log below, then update [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md). Only the project owner closes items.

## Business data still to be received

| ID | Needed | Q | Module | Business impact | Blocks dev | Safe provisional approach | Before deploy |
|---|---|---|---|---|---|---|---|
| PC-01 | Complete rental inventory and categories | 1, 2 | Items | Cannot take real bookings | No | Synthetic items based on the Q1 groups; import or entry screen | Yes |
| PC-02 | Quantity owned per item | 2 | Inventory | Wrong availability | No | Synthetic quantities; opening stock is a recorded movement | Yes |
| PC-03 | Rental price per item per event | 2, 4 | Items, bookings | Wrong bills | No | Required price field, no default | Yes |
| PC-04 | Replacement price per item. Does "full price" mean the cost of a new item? | 14 | Losses | Over- or under-charging customers | No | **Answered by the client 2026-12-11 (log below): "do the suitable"; kept.** Separate replacement price field, never derived from the rental price; charging needs a set price | Rule done; prices still to be received |
| PC-05 | Low-stock number per item, and "low" measured against what | 3 | Items, dashboard | Noisy or missing warnings | No | **Answered by the client 2026-12-11 (log below): compared with the equipment available; kept.** Optional threshold per item, compared with units available today; blank means no warning | Rule done; numbers still to be received |
| PC-06 | Actual food menu, English and Sinhala names | 7, 17 | Menu | Cannot take real catering orders | No | Synthetic menu | Yes |
| PC-07 | Selling price per food item. Is a plate price always the sum of its items? | 7 | Menu, bookings | Wrong quotes | No | Plate price is the sum of item prices; agreed line price is editable and stored | Yes |
| PC-08 | Cost per food item, and who maintains it | 31 | Costing | Misleading margins | No | One optional cost per serving; blank shows "cost not set", not zero | Yes |
| PC-09 | Is ingredient-level costing wanted? | 31 | Costing | Large scope change | No | **Answered by the client 2026-12-11 (log below): only a cost per food item.** Not built, and not wanted. Not built. Keep cost behind one function so a recipe source could replace it | Done |
| PC-10 | Logo file | 16, 29 | Invoice, branding | Unbranded bill | No | Logo slot that collapses when empty | Yes |
| PC-11 | Business address, phone, and terms and conditions text | 16, 29 | Invoice, settings | Bill unusable for customers | No | Settings fields; unmistakable sample text in development; block issue while required fields are empty | Yes |
| PC-12 | Sample of the current bill | 15 | Invoice | Layout rework | No | Neutral A4 template separate from invoice data | Yes |

## Policies to confirm

| ID | Question | Q | Module | Business impact | Blocks dev | Safe provisional approach | Before deploy |
|---|---|---|---|---|---|---|---|
| PC-13 | When should reminders appear (day before, on the day, when late), and how does the boss see them? | 12 | Alerts | Missed collections | No | **Answered by the client 2026-12-11 (log below): "recommended"; kept.** Dashboard shows due tomorrow, due today and overdue; notification time is a setting | Done |
| PC-14 | Cancellation after vegetables are ordered or cooking starts: what is owed? Is an advance refunded when cancelled earlier? | 21 | Bookings, payments | Disputes over money | No | **Answered by the client 2026-12-11 (log below): "they have to pay some money"; kept.** Staff type the agreed amount; no rule or percentage was given. Record when preparation started. Charge nothing automatically; staff record any agreed charge or refund by hand | Done |
| PC-31 | If a customer cancels after equipment was delivered but before vegetables are ordered or cooking starts, may a charge be recorded? Is it different for equipment-only bookings? | 21 | Bookings, payments | Charging a customer whom Q21 says owes nothing, or losing rent for delivered equipment | No | **Answered 2026-12-09 (log below): yes.** A charge may be recorded once any equipment was sent out, with food or without, before preparation starts too. Before anything is sent and before preparation starts, nothing is owed (Q21). Staff type the agreed amount (PC-14). Code: `cancellationMayCharge` in `src/main/domain/booking-status.js` | Done |
| PC-15 | Do the 2-3 people need separate logins? | 27 | Access, audit | Weak accountability | No, but decide before Phase 1 ends | **Answered by the client 2026-12-11 (log below): no separate sign-ins; the owner is the only user (PC-19).** Kept: no password, the name list stays for the activity history. No login. Operator name picked from a list and stored in audit entries; described as a label, not proof of identity | Done |
| PC-18 | What does "accounting records" mean: ledger, cash book, profit and loss, something an accountant needs? Which unpaid bookings count as "owed"? | 25 | Accounting | Wrong reports delivered | No, but settle before Phase 4 | **Answered by the client 2026-12-11 (log below): "do the suitable"; kept, without an "owed at month end" figure.** Income ledger, expense ledger, cash book, monthly summary. Profit = net payments received - expenses. Show owed for past and upcoming events separately | Done |
| PC-19 | Who may approve a shortage override: the respondent, the boss, or any staff member? | 9, 12 | Bookings | Unauthorized overbooking | No | **Answered by the client 2026-12-11 (log below): the owner is the only user ("Owner only, he do everything").** Kept: any operator may override with a reason. Any operator may override; name and reason required | Done |
| PC-20 | Can an item returned in the morning go out again the same day? | 5, 9 | Availability | Lost bookings, or shortages | No | **Answered by the client 2026-12-11 (log below): yes, no cut-off time given.** Equipment that comes back on a day may go out on that day: on a shared day a booking's last day and another's first day do not overlap (returns counted before sends). One booking's own days still count in full. Code: `demandIntervals` and `peakDemand` in `src/main/domain/availability.js` | Done |
| PC-21 | Does "next day" run from the last collection trip? What if there is only one trip? Is the charge automatic? | 13 | Losses | Wrong charges | No | **Answered by the client 2026-12-11 (log below): yes, and staff keep confirming; kept.** Deadline is the calendar day after the collection where the shortfall was recorded. The system lists it; staff confirm the loss and charge | Done |
| PC-22 | Is repairable damage also charged at full price? Who keeps the item after payment? | 14 | Losses, stock | Disputes; wrong stock | No | **Answered by the client 2026-12-11 (log below): full price; Lakshitha Catering keeps the item; kept.** Propose the full replacement price, let staff confirm or waive with a reason; the unit stays `damaged` until repaired or written off | Done |
| PC-23 | Is "transport" a note, a charge, or both? | 6 | Bookings, invoice | Missed income | No | **Answered by the client 2026-12-11 (log below): both; kept.** Transport note plus an optional manually entered charge | Done |
| PC-24 | When is the bill issued, and how should charges found after the event appear? | 8, 14 | Invoice | Numbering and layout | No, but settle before Phase 4 | **Answered by the client 2026-12-11 (log below): "do the suitable"; kept.** Staff choose when to issue. Charges after issue go on a supplementary invoice with its own number that refers to the first | Done |
| PC-27 | Are discounts given? | - | Bookings, invoice | Manual workarounds | No | **Answered by the client 2026-12-11 (log below): a percentage or an amount, fixed at confirmation, and no "Reduce the price".** Staff type an amount in rupees or a percentage, with a reason, on Price & review. A percentage follows the price while the booking is a draft. Once the customer says yes, the discount stays. "Reduce the price" is removed; "Reduce charge" on a loss stays. No Settings switch | Done |
| PC-32 | Equipment sets: how is a set priced, and is it shown as one line? | - | Items, bookings, invoice | Wrong rent for sets; confusing invoices | No | **Asked for by the client 2026-12-10, confirmed 2026-12-11 (log below).** Built as ADR 0011: staff make their own sets; each set has the price the owner types; stock, trips and losses stay per item. The invoice shows only the set name, the number of sets and the price. The set price is fixed at confirmation like every agreed price | Done |
| PC-29 | Should quotations be printed or sent? | 10 | Bookings | Extra document | No | **Answered by the client 2026-12-11 (log below): print and PDF.** A quotation for a draft or confirmed booking can be printed or saved as a PDF. It has no invoice number, records nothing and is not income | Done |

## Operation and deployment

| ID | Question | Q | Module | Business impact | Blocks dev | Safe provisional approach | Before deploy |
|---|---|---|---|---|---|---|---|
| PC-16 | OneDrive or Google Drive? Does the client have an account with space, and agree to this approach? | 28 | Backup | No off-site copy | No | **Answered by the client 2026-12-11 (log below): Google Drive.** Since 2026-12-16 the program saves straight into the Google Drive of the Gmail address typed in Settings (ADR 0012). A folder can still be chosen too | Done |
| PC-17 | How long should backups be kept? | 28 | Backup | Storage use, recovery range | No | **Answered by the client 2026-12-11 (log below): "what you recommend"; kept.** Configurable; start with the 10 newest, 14 daily, 8 weekly and 12 monthly; safety copies made before a restore are kept 30 days. Never delete the newest verified backup. No backup is made on a day without changes or while the program is closed | Done |
| PC-25 | Do staff share one Windows account, or have their own? | 26, 27 | Data location, installer | Records split across databases | No longer | **Answered 2026-12-09 (log below): one computer, one shared Windows account.** The records stay in `%ProgramData%\Lakshitha Catering` (ADR 0005, now accepted). The Users-group permission set by the installer stays, so a second account added later still works. M-11 is optional | Done |
| PC-26 | Should cloud backup copies be encrypted? A lost passphrase makes them useless | 28 | Backup | Customer data exposure, or unrecoverable backups | No | **Answered by the client 2026-12-11 (log below): no password ("no need").** Kept; KI-03 closed as the client's decision. Unencrypted, relying on the client's cloud account; explain the risk to the client | Done |
| PC-28 | Confirm the delivery date and year, training dates, and price for the added features | 30 | Delivery | Commercial dispute | No | Project owner handles with the client | Yes |
| PC-30 | At go-live, which items are already out, which bookings are open, and who owes money? | - | Onboarding | Wrong stock and balances from day one | No | **Answered 2026-12-09 (log below): this approach is approved.** Enter open bookings as real bookings. Opening stock is a labelled movement; every entry is audited. Opening bookings and payments carry no label of their own, so the go-live checklist (`docs/handover/GO_LIVE_CHECKLIST.md`, section 6) says how to record money received before go-live. The data itself (which items are out, who owes what) is still collected at go-live | Method done; data at go-live |

## Resolution log

| Date | ID | Client's words | Channel | Recorded by |
|---|---|---|---|---|
| 2026-12-09 | PC-25 | "One pc, one acc." | Given by the project owner in a development session. The client's own words and channel are not recorded; the project owner may add them | Lead (Claude Code), on the project owner's instruction |
| 2026-12-09 | PC-31 | "charge" | As above | As above |
| 2026-12-09 | PC-27 | "remove" (the project owner's decision on the switched-off discount feature). Replaced on 2026-12-10, see below | As above | As above |
| 2026-12-10 | PC-27 | "client is requesting to add a discount option in the final price" (the client's request, relayed by the project owner with a screenshot of Price & review). A client answer outranks the earlier project-owner decision. Amount in rupees with a reason, fixed at confirmation: the lead's choice from the earlier built design, not stated by the client | Relayed by the project owner in a development session | Lead (Claude Code), on the project owner's instruction |
| 2026-12-10 | PC-32 | "The client want to rent the equipments as a set like Set1- 10chairs,2 buffet tables,Buffet set. Set 2- 10 chairs,tables. Like this, so add a option to make their own Sets and in the new booking equipment part also available those created sets"; asked how a set is priced: "price also dicided by the owner, make a input field for it". Contents on the invoice and the price fixed at confirmation: the lead's choices, not stated by the client | Relayed by the project owner in a development session | Lead (Claude Code), on the project owner's instruction |
| 2026-12-09 | PC-30 | "Enter open bookings as real bookings. Opening stock is a labelled movement; every entry is audited. Opening bookings and payments carry no label of their own, so the go-live checklist must say how to record money received before go-live" (the provisional approach, approved as written) | As above | As above |
| 2026-12-11 | PC-16 | "drive" (Google Drive) | Relayed by the project owner in a development session, as the client's answers to `docs/CLIENT_CONFIRMATIONS.md`. Where the project owner clarified an answer when asked, both are recorded | Lead (Claude Code), on the project owner's instruction |
| 2026-12-11 | PC-17 | "what u recomend" | As above | As above |
| 2026-12-11 | PC-26 | "no need" (no password on backups) | As above | As above |
| 2026-12-11 | PC-13 | "recomended" | As above | As above |
| 2026-12-11 | PC-14 | "They have to pay some money" | As above | As above |
| 2026-12-11 | PC-21 | "yes"; asked whether the charge should be automatic, the project owner chose "Keep staff confirming" | As above | As above |
| 2026-12-11 | PC-22 | "client"; asked who keeps the item, the project owner chose "Lakshitha Catering keeps it" | As above | As above |
| 2026-12-11 | PC-04, PC-24, PC-18 | "do the suitable" (each) | As above | As above |
| 2026-12-11 | PC-15 | "No, actually no need 3 users" | As above | As above |
| 2026-12-11 | PC-19 | "owner"; clarified: "Now there is only one user. Owner only, he do everything" | As above | As above |
| 2026-12-11 | PC-20 | "yes" (no cut-off time given). Returns counted before sends on a shared day: the lead's choice | As above | As above |
| 2026-12-11 | PC-05 | "less stock equipments" | As above | As above |
| 2026-12-11 | PC-23 | "both" | As above | As above |
| 2026-12-11 | PC-27 | "both percentage,yes, no need reduce the pricce just discount" (percentage as well as an amount; the discount stays fixed at confirmation; remove "Reduce the price") | As above | As above |
| 2026-12-11 | PC-29 | "yes"; asked how, the project owner chose "Print and PDF" | As above | As above |
| 2026-12-11 | PC-09 | "only food item" | As above | As above |
| 2026-12-16 | PC-16 | "The client need to backup to the google drive. So set a input box to add his gmail and connect to the drive and backing up." | Relayed by the project owner in a development session | Lead (Claude Code), on the project owner's instruction |
| 2026-12-11 | PC-32 | "set name. yes" (the invoice shows only the set name; the set price stays fixed at confirmation) | As above | As above |
