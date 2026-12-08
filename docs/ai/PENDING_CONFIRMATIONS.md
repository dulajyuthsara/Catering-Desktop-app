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
| PC-04 | Replacement price per item. Does "full price" mean the cost of a new item? | 14 | Losses | Over- or under-charging customers | No | Separate replacement price field, never derived from the rental price; charging needs a set price | Yes |
| PC-05 | Low-stock number per item, and "low" measured against what | 3 | Items, dashboard | Noisy or missing warnings | No | Optional threshold per item, compared with units available today; blank means no warning | Yes |
| PC-06 | Actual food menu, English and Sinhala names | 7, 17 | Menu | Cannot take real catering orders | No | Synthetic menu | Yes |
| PC-07 | Selling price per food item. Is a plate price always the sum of its items? | 7 | Menu, bookings | Wrong quotes | No | Plate price is the sum of item prices; agreed line price is editable and stored | Yes |
| PC-08 | Cost per food item, and who maintains it | 31 | Costing | Misleading margins | No | One optional cost per serving; blank shows "cost not set", not zero | Yes |
| PC-09 | Is ingredient-level costing wanted? | 31 | Costing | Large scope change | No | Not built. Keep cost behind one function so a recipe source could replace it | Only if wanted |
| PC-10 | Logo file | 16, 29 | Invoice, branding | Unbranded bill | No | Logo slot that collapses when empty | Yes |
| PC-11 | Business address, phone, and terms and conditions text | 16, 29 | Invoice, settings | Bill unusable for customers | No | Settings fields; unmistakable sample text in development; block issue while required fields are empty | Yes |
| PC-12 | Sample of the current bill | 15 | Invoice | Layout rework | No | Neutral A4 template separate from invoice data | Yes |

## Policies to confirm

| ID | Question | Q | Module | Business impact | Blocks dev | Safe provisional approach | Before deploy |
|---|---|---|---|---|---|---|---|
| PC-13 | When should reminders appear (day before, on the day, when late), and how does the boss see them? | 12 | Alerts | Missed collections | No | Dashboard shows due tomorrow, due today and overdue; notification time is a setting | Yes |
| PC-14 | Cancellation after vegetables are ordered or cooking starts: what is owed? Is an advance refunded when cancelled earlier? | 21 | Bookings, payments | Disputes over money | No | Record when preparation started. Charge nothing automatically; staff record any agreed charge or refund by hand | Yes |
| PC-15 | Do the 2-3 people need separate logins? | 27 | Access, audit | Weak accountability | No, but decide before Phase 1 ends | No login. Operator name picked from a list and stored in audit entries; described as a label, not proof of identity | Yes |
| PC-18 | What does "accounting records" mean: ledger, cash book, profit and loss, something an accountant needs? Which unpaid bookings count as "owed"? | 25 | Accounting | Wrong reports delivered | No, but settle before Phase 4 | Income ledger, expense ledger, cash book, monthly summary. Profit = net payments received - expenses. Show owed for past and upcoming events separately | Yes |
| PC-19 | Who may approve a shortage override: the respondent, the boss, or any staff member? | 9, 12 | Bookings | Unauthorized overbooking | No | Any operator may override; name and reason required | Yes |
| PC-20 | Can an item returned in the morning go out again the same day? | 5, 9 | Availability | Lost bookings, or shortages | No | No: both the from-date and the to-date are fully occupied | Yes |
| PC-21 | Does "next day" run from the last collection trip? What if there is only one trip? Is the charge automatic? | 13 | Losses | Wrong charges | No | Deadline is the calendar day after the collection where the shortfall was recorded. The system lists it; staff confirm the loss and charge | Yes |
| PC-22 | Is repairable damage also charged at full price? Who keeps the item after payment? | 14 | Losses, stock | Disputes; wrong stock | No | Propose the full replacement price, let staff confirm or waive with a reason; the unit stays `damaged` until repaired or written off | Yes |
| PC-23 | Is "transport" a note, a charge, or both? | 6 | Bookings, invoice | Missed income | No | Transport note plus an optional manually entered charge | Yes |
| PC-24 | When is the bill issued, and how should charges found after the event appear? | 8, 14 | Invoice | Numbering and layout | No, but settle before Phase 4 | Staff choose when to issue. Charges after issue go on a supplementary invoice with its own number that refers to the first | Yes |
| PC-27 | Are discounts given? | - | Bookings, invoice | Manual workarounds | No | No discount feature; the agreed line price is editable before confirmation | No |
| PC-29 | Should quotations be printed or sent? | 10 | Bookings | Extra document | No | Draft bookings on screen only | No |

## Operation and deployment

| ID | Question | Q | Module | Business impact | Blocks dev | Safe provisional approach | Before deploy |
|---|---|---|---|---|---|---|---|
| PC-16 | OneDrive or Google Drive? Does the client have an account with space, and agree to this approach? | 28 | Backup | No off-site copy | No | Provider-neutral: staff choose a folder | Yes |
| PC-17 | How long should backups be kept? | 28 | Backup | Storage use, recovery range | No | Configurable; start with 14 daily, 8 weekly and 12 monthly. Never delete the newest verified backup | Yes |
| PC-25 | Do staff share one Windows account, or have their own? | 26, 27 | Data location, installer | Records split across databases | **Yes, before the data directory is fixed in Phase 1** | None is safe to assume. Keep the path in one function until answered | Yes |
| PC-26 | Should cloud backup copies be encrypted? A lost passphrase makes them useless | 28 | Backup | Customer data exposure, or unrecoverable backups | No | Unencrypted, relying on the client's cloud account; explain the risk to the client | Yes |
| PC-28 | Confirm the delivery date and year, training dates, and price for the added features | 30 | Delivery | Commercial dispute | No | Project owner handles with the client | Yes |
| PC-30 | At go-live, which items are already out, which bookings are open, and who owes money? | - | Onboarding | Wrong stock and balances from day one | No | Enter open bookings as real bookings; opening entries are labelled and audited | Yes |

## Resolution log

| Date | ID | Client's words | Channel | Recorded by |
|---|---|---|---|---|
| | | None yet | | |
