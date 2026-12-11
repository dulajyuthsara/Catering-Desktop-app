# Client acceptance checklist: Lakshitha Catering & Event Rental

For the client's owner and TriVista Labs, together, at acceptance. Use it on the office computer, with the program installed (`docs/user/INSTALLATION_GUIDE.md`).

**How to use it**

1. Work down the tables in order. Do each row on the screen. Use **invented** customers, items and amounts for the test, never the client's real records. Use a copy of the program that has no real records, or remove the test records afterwards with a restore of a backup made before the test.
2. Write **Pass** or **Fail** in the column. A step that cannot be done is a **Fail**, not a skip. Write what you saw in **Notes**.
3. Names in **bold** are the program's own labels. Several screens were being adjusted when this list was written (the left menu at small heights, payment totals, the order of tabs on **Collect back**, the overdue tile on the Dashboard, date boxes, plural wording). If a label differs a little from this list, write the difference in Notes. That is not a fail by itself.
4. **PC-nn** marks a row that depends on a question the client has not yet answered. The program does what the written provisional choice says (`docs/ai/PENDING_CONFIRMATIONS.md`). The client must say whether that choice is right. In Notes, write "accepted" or "change to: ...".
5. **[Manual]** marks a point that has only been tried with stand-ins in automated tests, or not at all. It must be tried here, for real.

Each client answer (Q1 to Q31) is quoted in short from `docs/ai/PROJECT_CONTEXT.md`. Where the answer was brief, the row says what the program does with it. How each point is tested by machine is in `docs/REQUIREMENTS_TRACEABILITY.md`.

**Status when this checklist was written (9 December 2026).** The program is built and tested by machine on a development computer. It has not been installed on the office computer, tried on a real printer, a real USB drive or a real OneDrive or Google Drive folder, or checked by a person who reads Sinhala. See `docs/handover/HANDOVER_REPORT.md`.

---

## Part 1. The client's answers (Q1 to Q31)

| Row | What the client said | What to do on the screen | What should happen | PC | Pass / Fail | Notes |
|---|---|---|---|---|---|---|
| Q1 | "We sell food and rent out buffet sets, plates, wash basins, cups etc." Two business lines | 1. Open **Item categories** and add a category such as "Plates". 2. Open **Rental items** and add an item. 3. Open **Food menu**, add a food category and a food item | Rental items and food items are kept apart. Both can be added. A category in use cannot be deleted | PC-01 | | |
| Q2 | An item list with quantities and prices will be supplied: "yes" | 1. Add three items with **Quantity owned now**, **Rental price per event** and **Replacement price** | Each item shows its quantity and price in **Rental items**. The list from the client has not arrived, and there is no import. Items are typed in | PC-01, PC-02, PC-03 | | |
| Q3 | A low-stock warning: "yes" | 1. On an item, set **Low-stock warning** to a number above the quantity. 2. Open the Dashboard | The item appears under **Needs attention** as low stock. With the box empty, no warning | PC-05 | | |
| Q4 | Rent is "fixed price for the whole event" | 1. Take a booking with one item for 1 day. Note the total. 2. Edit the dates so it runs for 5 days | The rental total is the same | | | |
| Q5 | Usual length "2-6 days no extra charge" | 1. Make a booking for 6 days | No charge is added for the extra days. A late return does not add a charge by date | | | |
| Q6 | Order details: name, phone, address, event, time needed, transport | 1. Start a **New booking**. 2. Choose a customer, event name, date, time and transport | These details can be entered. The customer's address is optional. The time is needed only to confirm. Transport is a note and an optional typed charge | PC-23 | | |
| Q7 | Price for each food item. Plate price depends on the items | 1. Add a plate with two food items. 2. Tick **Use an agreed price for this plate** and type a price | The plate price is the sum of the items, or the agreed price if one is typed. The agreed price is kept | PC-06, PC-07 | | |
| Q8 | Invoice numbers like INV-0001, INV-0002: "that would be fine" | 1. Issue two invoices (as in row F-4 below) | The numbers are in order, for example INV-0001 then INV-0002 (the number part can be changed in **Settings**, **Invoices**). A number is never used twice | PC-24 | | |
| Q9 | Two customers want the same items: "I would be able to negotiate with the customer" | 1. Make two confirmed bookings that need more of an item than you own on the same day. 2. On the second, choose **Confirm anyway...** and type a reason | The program warns and shows the other booking with its phone number. Nothing is saved until a reason is typed. The booking is saved with a shortage and listed in **Needs attention** | PC-19 | | |
| Q10 | Reserve when "customer says yes" | 1. Save a booking as a draft and check availability of its items. 2. Confirm it | A draft reserves nothing. Confirming reserves the equipment. No advance is needed | | | |
| Q10-q | A quotation before the customer says yes (answered 2026-12-11, PC-29) | 1. Open a draft booking with food or equipment. 2. Press **More**, then **Quotation (print or PDF)**. 3. Read the notice, then press **Save as PDF** and **Print**. 4. Confirm the booking and open the quotation again. 5. Open a booking with no food or equipment and try again | The title is "Quotation", with the booking reference, today's date, the agreed lines and a **Total**. There is no invoice number, no payment and no balance. The draft says "This is a quotation, not an invoice. The equipment is reserved only when the booking is confirmed." The confirmed one says "This is a quotation, not an invoice. The booking is confirmed and these prices are agreed." The PDF is named `Quotation-<booking reference>.pdf`. The empty booking says "There is nothing to quote for ... yet. Add food or equipment first." **[Manual]** Print on the office printer | | | |
| Q11 | Several trips: "yes sometimes" | 1. On a confirmed booking, **Send out** part of the items. 2. Send the rest on a second trip. 3. **Collect back** in two trips | Each trip is saved separately. The totals out and back are right. More than was sent cannot be collected | | | |
| Q12 | Reminders "to me or boss" | 1. Make a booking with equipment due back today. 2. Open the Dashboard. 3. Set **Show reminders at** to a time a few minutes ahead and wait | The Dashboard lists it with the phone number. **[Manual]** A Windows notification appears once while the program is open, and clicking it opens the program | PC-13 | | |
| Q13 | Unreturned items: "they should pay or return in next day" | 1. Collect back a booking and tick the last-collection box, with less than was sent. 2. Open **Missing & damaged** | The missing units are listed with a return-or-pay-by date (1 day by default). Nothing is charged by itself. It shows as **Missing**, not **Overdue** | PC-21 | | |
| Q14 | Broken or lost: "charging full price per item" | 1. In **Missing & damaged**, **Confirm lost and charge** on a missing unit. 2. Record a damaged unit and **Confirm charge** | The charge is the full **Replacement price**, shown before you confirm, and added once. An item with no replacement price cannot be charged | PC-04, PC-22 | | |
| Q15 | A sample of the current bill will be supplied: "yes" | 1. Compare the program's invoice with the client's own bill | The layout is a neutral A4 layout. The sample was not received, so the client says whether the layout is acceptable | PC-12 | | |
| Q16 | The bill shows logo, business name, address, phone number, terms and conditions | 1. Fill in **Settings**, **Business**, with a logo. 2. Preview an invoice | All five appear on the invoice. Without the logo the name stands alone | PC-10, PC-11 | | |
| Q17 | An English bill. Menu items "in both languages" | 1. Add a food item with a Sinhala name, and a rental item with a Sinhala name. 2. Search for each by its Sinhala name. 3. Put them on a booking and preview the invoice | The names are kept, found by search, and shown on screens and paper. **[Manual]** A person who reads Sinhala checks every letter on screen, on the invoice PDF and in Excel | | | |
| Q18 | Advance: "most of the time we take no advanced payment" | 1. Confirm a booking with no payment | It confirms with no advance. An advance may be recorded | | | |
| Q19 | Instalments: "keep the record" | 1. Record three payments on one booking on different days | Each is listed with its date and method, and the balance falls each time | | | |
| Q20 | Security deposit: "no" | 1. Look at **Record payment** and **Record refund** | There is no deposit type anywhere | | | |
| Q21 | Cancelling "before the vegetable ordering and cooking": no payment needed | 1. Cancel a booking with food, before food preparation starts and before any equipment is sent. 2. On another, set the food stage to **Cooking started** and cancel. 3. On a third (also an equipment-only one), send out some equipment and cancel | The first cancels with no charge box and says "No charge is possible, because food preparation has not started and no equipment was sent out." (an equipment-only booking says "No charge is possible, because no equipment was sent out."). The second and third show **Cancellation charge (optional)**, which staff fill by hand. The program never adds a charge by itself | PC-14, PC-31 | | |
| Q22 | Payment methods: "cash, bank, cheque" | 1. Record one payment with each method | Exactly **Cash**, **Bank transfer** and **Cheque** are offered. A cheque needs its number and bank | | | |
| Q23 | Nine cost types: raw material, vegetables, fish, chicken, transport, staff pay, repairs, electricity, other | 1. Open **Expenses**, **Categories** | The nine categories are there before any expense is entered | | | |
| Q24 | Costs are a "general business cost" | 1. Record an expense | There is no place to link it to a booking | | | |
| Q25 | "That would be enough and I need accounting records too": a monthly summary and accounting records | 1. Open **Accounting**. Look at **Monthly summary**, **Income ledger**, **Expense ledger**, **Cash book**, **Customers owe**. 2. Press **Export to Excel** on one | The figures match the payments and expenses entered. Income is payments received, not invoices. Profit is payments less refunds and expenses. The Excel file opens in the office's Excel. The client says whether these are the "accounting records" they meant | PC-18 | | |
| Q26 | Computer: "windows 11" | 1. Check the computer's Windows version (Windows **Settings**, **System**, **About**) 2. Open the program from the Desktop shortcut | Windows 11. The program starts. **[Manual]** This is the first time it runs on the real computer | PC-25 | | |
| Q27 | "Office computer 2-3 people use it" | 1. Add the staff names in **Settings**, **Staff and sign-in**. | The names appear in **Who is working?** and on the **Activity log**. The staff share one Windows account (PC-25). **[Manual, optional]** Only if a second Windows account is ever added: it can save after the first has closed the program, and is told the program is in use while it is open in the first (M-11) | PC-15, PC-25 | | |
| Q28 | "Every day backup needed, it needs to update continuously to the cloud" | 1. In **Settings**, **Backup**, choose the OneDrive or Google Drive folder. 2. Press **Back up now**. 3. Wait, then look at the OneDrive or Google Drive web page. 4. Read the daily time | A checked backup is on the computer and a copy is in the folder. **[Manual]** The file reaches the provider's web page. The program says "copied to the folder" and never claims an upload. A backup is made daily at the set time while the program is open | PC-16, PC-17, PC-26 | | |
| Q29 | The logo and business details will be supplied: "yes" | 1. Enter the real name, address, phone and logo in **Settings**, **Business** | They appear on the next invoice. Invoices issued earlier keep their old details | PC-10, PC-11 | | |
| Q30 | Deadline "end of january" | Not a program feature | Delivery date and year, training dates and the price of the added features are agreed by the project owner and the client in writing | PC-28 | | |
| Q31 | "A costing system for menu, adding cost per each food item" | 1. Add a **Cost per serving** to two food items. 2. Open **Menu costing**. Use the **Plate calculator** | Price, cost, profit and margin are shown, marked **Estimated**. A food item without a cost says the profit is not complete. Costs are not expenses and are not printed for customers | PC-08, PC-09 | | |

---

## Part 2. The seven features in the Project Description (F-1 to F-7), and later additions (F-8, F-9)

| Row | Feature | What to do on the screen | What should happen | PC | Pass / Fail | Notes |
|---|---|---|---|---|---|---|
| F-1 | Item categories with quantities and prices | 1. Add two categories and three items with quantities and prices. 2. Open the item list | Categories, **Total owned**, **In store** and **Price per event** show for each item | PC-01 to PC-03 | | |
| F-2 | A bill printed or saved as PDF | 1. Issue an invoice. 2. Press **Print**, then **Save as PDF** | **[Manual]** It prints on A4 on the office printer with nothing cut off. The PDF opens in a PDF reader. No cost or profit is on the invoice | PC-11 | | |
| F-3 | Rental dates | 1. Take a booking with equipment for given days | The days are kept. Equipment that comes back on a day can go out again that day, as the note under the dates says. The price does not change with the days | | | |
| F-4 | Unique invoice numbers | 1. Issue two invoices. 2. Void one and issue a replacement | Each has its own number. A void number is not given again | PC-24 | | |
| F-5 | Alerts for items due today and overdue | 1. Have a booking with equipment due today and another past its return date | The Dashboard and **Collect back** show both with phone numbers. Overdue shows after the date passes | PC-13 | | |
| F-6 | Stock: owned, out and available | 1. Open an item. Read **Total owned**, **In store**, **Out with customers**. 2. Open its **Availability** tab and check a date range | The figures change correctly after a send-out and a collection. Available is the stock less the busiest day's demand. A booking that ends on a day does not count against one that starts on that day | | | |
| F-7 | Accounting: monthly income, costs, profit, unpaid balances | 1. Record payments and expenses in one month. 2. Open **Accounting** and **Reports** | Monthly figures match what was entered. **Customers owe** shows unpaid balances. Excel and PDF show the same figures | PC-18 | | |
| F-8 | A discount (answered 2026-12-10 and 2026-12-11, PC-27) | 1. In a draft booking, on **Price & review**, next to **Discount as** choose **Percentage**, type 10 and a reason. 2. Change a quantity and look at the total. 3. Confirm, change a quantity, and look again. 4. Preview the invoice. 5. On a booking with money received, press **More**, then **Record refund** | Under **Discount as**, **Amount** and **Percentage** are offered. The totals show "Discount 10%" and follow the price while the booking is a draft. After confirming, the discount amount stays the same. The invoice says "Discount 10%" while the amount is still 10% of the price, otherwise "Discount". The refund window says "A refund is money you pay back to the customer. The price stays the same, so what the customer owes goes up by this amount." There is no **Reduce the price** anywhere | | | |
| F-9 | An equipment set on the invoice (answered 2026-12-11, PC-32) | 1. Add a set to a booking. 2. Preview the invoice | The set appears as one line with its name, the number of sets, the price and the amount. Its contents are not listed | | | |

---

## Part 3. Handover deliverables

| Row | Deliverable | What to do | What should happen | PC | Pass / Fail | Notes |
|---|---|---|---|---|---|---|
| D-1 | The program installed and shortcut on the desktop | 1. Follow `INSTALLATION_GUIDE.md`. 2. Open the program from the shortcut. 3. Close and open it again | **[Manual]** It installs, starts, and the records are kept. The SmartScreen warning (the installer is not signed) is noted | PC-25 | | |
| D-2 | Demonstration and training | 1. TriVista Labs demonstrates a booking from start to payment and invoice. 2. Each staff member does one booking themselves | Each trained person can take a booking, send out and collect equipment, record a payment and print an invoice. Write the names and dates of the training | PC-28 | | |
| D-3 | The client's logo and business details on the bill | See Q16 and Q29 | The real logo, name, address, phone and terms are on the printed invoice | PC-10, PC-11 | | |
| D-4 | A first backup, with a restore that was tested | 1. Press **Back up now** and read the result. 2. Test a restore with invented records (`INSTALLATION_GUIDE.md`, section 7). 3. If a second computer is available, restore the backup on it with **Use a backup from another computer** | "Backup made and checked." After the restore the records equal the backup. **[Manual]** A restore on a second computer has not been done yet. Write the date and which computer | PC-16, PC-17 | | |
| D-5 | A short user guide | 1. A staff member follows `USER_GUIDE.md` to take a booking, using only the guide | They finish without help. Write each step that was unclear | | | |
| D-6 | Backup and restore guide | 1. The owner reads `BACKUP_AND_RESTORE.md` and finds how to make a backup, restore, and copy to a USB drive | They can find each | | | |
| D-7 | Keeping the data private | 1. Read `ADMINISTRATOR_GUIDE.md`, section 8 with the owner | The owner knows that backups are not encrypted, and has chosen: Windows passwords, a screen lock, device encryption | PC-26 | | |

---

## Part 4. Open questions to answer at acceptance

The client has **not** answered these. Record the answer, the date and the person, and tell TriVista Labs. Questions in plain words are in `docs/CLIENT_CONFIRMATIONS.md`.

| PC | Question | Answer, date, who |
|---|---|---|
| PC-01 to PC-04, PC-06 to PC-08 | The items, quantities, prices, replacement prices, food menu, prices and costs | |
| PC-10, PC-11, PC-12 | Logo, address, phone, terms, sample bill | |
| PC-13 | When reminders appear and how the boss sees them | |
| PC-14 | Cancellation charges after food preparation starts | |
| PC-15, PC-19 | Separate sign-ins. Who may accept a shortage | |
| PC-16, PC-17, PC-26 | Backup provider, how long to keep backups, encryption | |
| PC-18 | What "accounting records" means | |
| PC-21 to PC-24 | Missing-equipment deadline, damage charges, transport, when the bill is issued | |
| PC-28 | Delivery date, training dates, price of the added features | |
| PC-30 | The facts on the day of go-live: items out, open bookings and unpaid money. The method is confirmed (`GO_LIVE_CHECKLIST.md`, section 6) | |

Answered by the client on 2026-12-11 (recorded in `docs/CLIENT_CONFIRMATIONS.md`), so not asked again: PC-20 (equipment back on a day may go out again that day), PC-27 (a percentage discount is added; "Reduce the price" is removed), PC-29 (a quotation can be printed or saved as a PDF), PC-32 (the invoice shows only the set name, not its contents).

Answered by the project owner on 2026-12-09, so not asked again: PC-25 (one computer, one shared Windows account), PC-27 (a discount on the final price, asked for by the client on 2026-12-10), PC-31 (a cancellation charge may be recorded once equipment was sent out, or once food preparation started).

---

## Sign-off

The client confirms that the rows above were tried, that each **Fail** has been written down, and that the open questions in Part 4 are recorded.

Rows passed: ______  Rows failed: ______  Rows not tried: ______

| | Name | Signature | Date |
|---|---|---|---|
| For Lakshitha Catering Service | | | |
| For TriVista Labs | | | |

Failed rows to be fixed before go-live: ______________________________________________
