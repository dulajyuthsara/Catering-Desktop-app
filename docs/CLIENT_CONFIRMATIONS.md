# Questions for Lakshitha Catering Service

Date: 2026-12-08, updated 2026-12-11. Reader: the project owner, in a meeting with the client, and the client.

**What this is for.** The program is built on safe assumptions for each point below. This list asks the client to confirm or change them. Each question says what the program does today, so the client can say "that is fine" or "change it".

**Based on.** `docs/ai/PENDING_CONFIRMATIONS.md` (the internal register, with the `PC` numbers) and what the program does in the code on 2026-12-08. When the client answers, the project owner records the answer in the register's resolution log. The project owner answered four on 2026-12-09 (questions 1, 6, 18 and the go-live line in Part B). The client answered the rest on 2026-12-11, passed on by the project owner; only question 12 is still open.

How to use it: ask the questions in order. Part A first. Parts B and C must be answered before the program is used for real work; Part C needs only short answers. Part D can wait but should not be forgotten.

Every "the program now" line describes the program before the answers of 2026-12-11. Where an answer changed the program, the answer line says what changed. The project owner may add where each answer came from.

---

## Part A. Ask first

### 1. Do the people who use the computer each have their own Windows account? (PC-25, Q26, Q27)

- **The program now:** it keeps all records in one place on the computer, `C:\ProgramData\Lakshitha Catering`, for every Windows account. Only one person can have the program open at a time. If a second person signs in to Windows and opens it, the program says the records are in use and does not open them. The installer asks for an administrator's approval once.
- **If the answer is different:** if everybody uses one account, nothing changes. If separate accounts are added later, nothing changes either, but staff must close the program before the next person opens it. Working at the same time on two computers is not part of this project.
- **Why first:** the place of the records cannot be changed lightly after real work starts.
- Answer: One office computer, one Windows account shared by the staff ("One pc, one acc."). Answered by the project owner on 2026-12-09. The records stay in `C:\ProgramData\Lakshitha Catering`. The check of a second Windows account (M-11) is needed only if a second account is ever added.  Date: 2026-12-09

---

## Part B. Needed before real use

### Lists and files we need from the client

| What | Why | PC | The program now |
|---|---|---|---|
| The full list of rental items, in groups | To take real bookings | PC-01 | Staff type the items in. There is no import of a list |
| How many of each item you own | Availability depends on it | PC-02 | Staff enter the starting quantity for each item |
| Rental price of each item, for one event | Bills | PC-03 | Every item needs a price. There is no default |
| The price to replace each item | To charge broken or lost items | PC-04 | A separate price. If it is empty, a loss cannot be charged until it is set. It is never taken from the rental price |
| The food menu, in English and Sinhala | Real catering orders | PC-06 | Invented examples in development only |
| Selling price of each food item | Quotes | PC-07 | Plate price is the total of its food items. Staff can type an agreed price for a plate, and it is kept |
| Cost of each food item, and who keeps it up to date | Profit figures | PC-08 | Cost is optional. An empty cost shows "not set" and is not counted as zero |
| Your logo | Bill | PC-10 | Without a logo, the business name is printed alone |
| Business address, phone number, terms and conditions | Bill | PC-11 | A bill cannot be issued while the name, address, phone number or terms are empty |
| A copy of your current bill | Layout | PC-12 | A plain A4 layout we designed |
| On the day you start: which items are out, which bookings are open, who owes money | Correct stock and balances from day one | PC-30 | Open bookings are entered as normal bookings. Nothing is imported. Method approved by the project owner on 2026-12-09 (`docs/handover/GO_LIVE_CHECKLIST.md`, section 6). The client still gives the facts on the day |

Answers: record when each item is received and by whom.

### 2. Which cloud folder do you use for backups: OneDrive or Google Drive, and is there space? (PC-16, Q28)

- **The program now:** staff choose any folder. The program copies a checked backup into it. The OneDrive or Google Drive program on the computer does the uploading. The program says "copied to the folder". It never says the file reached the internet.
- **If different:** nothing to change for either provider. If another way is wanted, it is extra work.
- Answer: Google Drive. Answered by the client, passed on by the project owner on 2026-12-11. Date: 2026-12-11. On 2026-12-16 the client asked to connect the program to his Google Drive with his Gmail address. Built: Settings, Backup.

### 3. How long should old backups be kept? (PC-17, Q28)

- **The program now:** the 10 most recent, then 14 daily, 8 weekly and 12 monthly backups. The newest checked backup is never removed. Staff can change the numbers in Settings. A daily backup is made at 17:00, and one is made two minutes after a change (at the latest 15 minutes). On a day with no new entries no new backup is made, and nothing is backed up while the program is closed. Is that all right?
- **If different:** the numbers are settings. No new work.
- Answer: "What you recommend". Answered by the client, passed on by the project owner on 2026-12-11. The numbers above stay.  Date: 2026-12-11

### 4. Should the backups be locked with a password? (PC-26)

- **The program now:** no. Anyone who can open the backup folder, or your cloud account, can read customer and money records. A forgotten password would make a locked backup useless.
- **If yes:** extra work. We would add it, and you would have to keep the password safe.
- We recommend a lock on the computer and two-step sign-in on the cloud account.
- Answer: No password ("no need"). Answered by the client, passed on by the project owner on 2026-12-11. Backups stay unlocked. We still recommend a lock on the computer and two-step sign-in on the Google account.  Date: 2026-12-11

### 5. When should return reminders appear, and how does the boss see them? (PC-13, Q12)

- **The program now:** the dashboard shows items due tomorrow, due today and late. A Windows message appears once at 08:00 while the program is open. The day before and the time are settings. Phone numbers show on the dashboard and not in the Windows message. Nothing appears while the program is closed or the computer is off. The reminders are on this computer only: the boss sees them only by using it.
- **If different:** times and days are settings. Another way for the boss to see them (a printout, a message to a phone) is extra work.
- Answer: "Recommended". Answered by the client, passed on by the project owner on 2026-12-11. The reminders stay as described.  Date: 2026-12-11

### 6. If a customer cancels after the vegetables are ordered or cooking has started, what do they owe? And is an advance given back when they cancel earlier? (PC-14, Q21)

- **The program now:** before ordering or cooking, nothing is charged. After that, the program charges nothing by itself. Staff type the amount agreed with the customer. If money was paid, it stays as credit, and staff choose to refund it now or later.
- **Also (PC-31):** if a customer cancels after we have taken the equipment to them, but before vegetables are ordered or cooking starts, can they be asked to pay something? Is it different if they rented only equipment? **The program now:** a charge may be recorded once any equipment was sent out, even if it all came back, with food or without. The cancel window then shows "Cancellation charge (optional)". Staff type the agreed amount. Before any equipment is sent and before food preparation starts, nothing is owed (Q21) and no charge is offered.
- **If different:** we can add a rule, such as a percentage, once you tell us what it is.
- Answer: Q21 and PC-14 are unchanged. For PC-31 the answer is "charge": if a customer cancels after equipment was sent out, a cancellation charge may be recorded, also before food preparation starts and also for equipment-only bookings. Answered by the project owner on 2026-12-09. Staff type the agreed amount. The program never adds one.  Date: 2026-12-09
- Answer: "They have to pay some money". Answered by the client, passed on by the project owner on 2026-12-11. This is what the program does: once vegetables are ordered or cooking has started, staff type the amount agreed with the customer. No fixed rule or percentage was given, so the program does not work one out.  Date: 2026-12-11

### 7. When a customer has not returned items, does "next day" count from the last collection trip? What if there was only one trip? Should the charge be automatic? (PC-21, Q13)

- **The program now:** when staff mark a collection as the last one, units still out are marked "missing" with the next day as the deadline. The number of days is a setting. The program lists them and reminds staff. It never charges by itself. Staff confirm the loss and the charge.
- **If different:** the deadline rule can change. An automatic charge would be a change in how the program handles money, and we would want a clear rule from you.
- Answer: Yes, "next day" counts from the last collection trip, and staff keep confirming the loss and the charge (nothing automatic). Answered by the client, passed on by the project owner on 2026-12-11.  Date: 2026-12-11

### 8. Is damaged (but repairable) equipment charged the full price too? Who keeps the item after the customer pays? (PC-22, Q14)

- **The program now:** the program suggests the full replacement price. Staff confirm the charge or cancel it with a reason. The damaged units cannot be rented until staff mark them repaired or written off. Staff can also lower a charge to part of the price, with a reason ("Reduce charge"). Is that all right, or is it only full price or nothing?
- **If different:** the suggested amount or the rule can change.
- Answer: Yes, the full price is suggested. After the customer pays, Lakshitha Catering keeps the item. Answered by the client, passed on by the project owner on 2026-12-11. The units stay "damaged" until staff mark them repaired or written off, as now.  Date: 2026-12-11

### 9. Is the replacement price the cost of a new item? (PC-04, Q14)

- **The program now:** it is a separate price for each item that you tell us. We do not guess it from the rental price.
- Answer: "Do the suitable". Answered by the client, passed on by the project owner on 2026-12-11. The separate replacement price stays.  Date: 2026-12-11

### 10. When is the bill given to the customer, and how are charges found after the event shown? (PC-24, Q8)

- **The program now:** staff choose when to issue it. A bill cannot be changed after it is issued. If the booking changes, the old bill is cancelled (it stays in the list as void) and a new one with a new number is issued. A charge found later, such as a lost item, goes on a second bill with its own number that refers to the first.
- **If different:** the layout and the wording of the extra bill can change.
- Answer: "Do the suitable". Answered by the client, passed on by the project owner on 2026-12-11. Staff choose when to issue; later charges go on a second bill, as now.  Date: 2026-12-11

### 11. What do you mean by "accounting records"? Which unpaid bookings count as "owed"? (PC-18, Q25)

- **The program now:** an income list (payments received), an expense list, a cash book (cash only), a monthly summary, and a list of what customers owe, with Excel and PDF files. Profit is payments received, less refunds, less expenses. A bill is not income until it is paid. Amounts owed for past events and for upcoming events are shown separately. There is no tax, payroll or full double-entry bookkeeping.
- **Also:** should the monthly summary also show how much customers owed at the end of that month? Today "owed" is a separate list.
- **If different:** ask your accountant what they need. Anything beyond the list above is extra work.
- Answer: "Do the suitable". Answered by the client, passed on by the project owner on 2026-12-11. The lists above stay. The monthly summary does not add an "owed at month end" figure; "owed" stays a separate list.  Date: 2026-12-11

### 12. Dates: what is the delivery date and year, the training dates, and the price for the added features? (PC-28, Q30)

- **The program now:** this is for the project owner and the client to agree. The earlier plan did not include menu costing, accounting records, cloud backup copies, several trips and Sinhala names.
- Answer: ______________________________  Date: __________

---

## Part C. Also needed before real use: short answers

### 13. Do the 2 to 3 people need separate sign-ins? (PC-15, Q27)

- **The program now:** no password. Staff pick their name from a list when the program starts, and the name is saved against what they do. This is a label, not proof of who it was. A password sign-in can be switched on in Settings.
- Answer: No separate sign-ins ("no need"). Answered by the client, passed on by the project owner on 2026-12-11. No password. The name list stays, so the activity history still shows a name.  Date: 2026-12-11

### 14. Who may approve selling equipment you do not have enough of (an override)? (PC-19, Q9, Q12)

- **The program now:** any person using the program can, if they type a reason. The name, the time, the reason and the numbers are saved and cannot be deleted. The shortage stays on the dashboard until it is solved.
- **If different:** we can restrict it to named people. That needs the sign-in in question 13.
- Answer: The owner. "Now there is only one user. Owner only, he do everything." Answered by the client, passed on by the project owner on 2026-12-11. Overrides stay as now: a reason is required and saved with the name.  Date: 2026-12-11

### 15. Can an item returned in the morning be rented out again the same day? (PC-20, Q5, Q9)

- **The program now:** no. Both the first and the last day count as fully used.
- **If yes:** a change in the availability rule. Tell us the cut-off time you would use.
- Answer: Yes. Answered by the client, passed on by the project owner on 2026-12-11. No cut-off time was given. The program now lets equipment that comes back on a day go out again on that same day: on a shared day, returns are counted before sends.  Date: 2026-12-11

### 16. What number counts as "low stock" for each item, and compared with what? (PC-05, Q3)

- **The program now:** each item can have a number. The warning shows when the units available today fall below it. If no number is set, there is no warning.
- Answer: Compared with the equipment available ("less stock equipments"). Answered by the client, passed on by the project owner on 2026-12-11. The rule above stays.  Date: 2026-12-11

### 17. Is "transport" a note, a charge, or both? (PC-23, Q6)

- **The program now:** both. A note on the booking, and an amount staff type if they charge for it.
- Answer: Both. Answered by the client, passed on by the project owner on 2026-12-11. No change.  Date: 2026-12-11

---

## Part D. Can wait, but decide

### 18. Do you give discounts? (PC-27)

- **The program now:** on the last step of a booking (Price & review), staff can type a discount amount and a reason. It comes off the total and shows on the invoice. Once the customer has said yes, the discount stays as agreed. After that, staff can lower a booking's price if they give a reason ("Reduce the price").
- Answer: Remove discounts. Answered by the project owner on 2026-12-09.  Date: 2026-12-09
- Answer: **Add a discount option in the final price.** Asked for by the client, passed on by the project owner on 2026-12-10. This replaces the answer above.  Date: 2026-12-10
- **Still to check with the client:** is an amount in rupees enough, or do you also want to type a percentage (for example 10%)? Is it all right that the discount cannot be changed after the customer says yes (use "Reduce the price" instead)?
- Answer: Both: a percentage or an amount in rupees. Yes, the discount stays as agreed once the customer says yes. Answered by the client, passed on by the project owner on 2026-12-11.  Date: 2026-12-11
- **Still to ask:** is it all right that staff can lower a booking's price after the customer said yes, with a reason ("Reduce the price")? It stays in the program until you say otherwise.
- Answer: No. "No need reduce the price, just discount." Answered by the client, passed on by the project owner on 2026-12-11. "Reduce the price" is removed from the program. "Reduce charge" for a damaged or lost item stays (question 8).  Date: 2026-12-11

### 19. Do you want quotations printed or sent to customers before they say yes? (PC-29, Q10)

- **The program now:** a draft booking is on the screen only. It reserves nothing.
- Answer: Yes, print and PDF. Answered by the client, passed on by the project owner on 2026-12-11. A quotation can be printed or saved as a PDF from a draft or confirmed booking. It has no invoice number and is not a bill.  Date: 2026-12-11

### 20. Do you want costing from ingredients (recipes), or only a cost for each food item? (PC-09, Q31)

- **The program now:** only a cost for each food item. Ingredient costing is not built and would be a large extra piece of work.
- Answer: Only a cost for each food item. Answered by the client, passed on by the project owner on 2026-12-11. No recipe costing.  Date: 2026-12-11

### 21. Equipment sets: is the invoice and the price as you want them? (PC-32)

- **The program now:** under Equipment sets, the owner makes sets such as "Set 1: 50 chairs, 2 buffet tables, 1 buffet set" and types the price of one set. In a booking's Equipment step, staff add a set and the number of sets. The invoice shows each set as one line, with its contents listed under it. Stock is still counted per item. Once the customer says yes, the set price stays as agreed (use "Reduce the price" to charge less). Changing a set later does not change bookings that already have it.
- Answer: Make sets with a price typed by the owner. Asked for by the client, passed on by the project owner on 2026-12-10.  Date: 2026-12-10
- **Still to check:** should the invoice list what is in each set, or only the set name? Is it all right that a set's price cannot be changed after the customer says yes?
- Answer: Only the set name. Yes, the set price stays as agreed once the customer says yes. Answered by the client, passed on by the project owner on 2026-12-11.  Date: 2026-12-11

---

## After the meeting

- The project owner records each answer, the date and how it was given in the resolution log of `docs/ai/PENDING_CONFIRMATIONS.md` and tells the engineers.
- Engineers change the program only through the settings or the single place named in the register, and update the test that names the `PC` number.
- Internal register: [PENDING_CONFIRMATIONS.md](ai/PENDING_CONFIRMATIONS.md). Traceability to the tests: [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md).
