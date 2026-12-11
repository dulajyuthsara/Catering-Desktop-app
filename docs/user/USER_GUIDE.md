# User guide: Lakshitha Catering & Event Rental

For the people who use the program every day in the office. Backup and restore have their own guide: `BACKUP_AND_RESTORE.md`.

**Status of this guide (9 December 2026).** It was written from the program's screens and from the automated tests that click through them. Nobody has followed it yet on the office computer, the installer has been built but not yet tried on the office computer, and the program has not been tried with the real printer, a real USB drive or the office's real data. Where this guide cannot be sure, it says **[Check on the office computer]**. Examples use invented names and amounts.

**Contact for help.** TriVista Labs. Email contact@trivistalabs.lk, phone 0781149001, 35 Edward Ln, Colombo 03, Sri Lanka.

---

## Contents

1. Getting started
2. The Dashboard
3. Customers
4. Bookings
5. Food menu, plates and costing
6. Rental items and stock
7. Send equipment out
8. Collect equipment back
9. Missing, damaged and lost equipment
10. Payments, refunds and credit
11. Invoices
12. Expenses
13. Accounting, reports and Excel
14. Activity log
15. Settings and staff
16. Words used in the program
17. When something goes wrong
18. What this guide could not confirm

---

## How to read the steps

- Names in **bold** are buttons, tabs or menu items exactly as the program shows them.
- "You see" says what the program shows when the step worked.
- "If not" says what to do when it did not.
- Nothing in the program is deleted by mistake. A payment, an invoice or an expense that was wrong is **reversed** or **corrected**, and the old entry stays in the list with the reason.
- The program asks before you leave a screen with typing that is not saved ("Leave without saving?" or "Discard what you typed?").
- **Dates:** a date box says "Choose or type a date". Press the calendar button beside it, or type the day first: `28 Jan 2027` or `28/1/2027`. The words `today` and `tomorrow` also work. The program shows every date as "28 Jan 2027", so there is no doubt about the month.

### The left menu

| Group | Items |
|---|---|
| (top) | Dashboard |
| Bookings | Bookings, Calendar, Customers |
| Equipment | Send out, Collect back, Missing & damaged, Rental items, Item categories |
| Food | Food menu, Menu costing |
| Money | Invoices, Payments, Expenses, Accounting, Reports |
| System | Activity log, Backup & restore, Settings |

Small numbers beside **Send out**, **Collect back** and **Missing & damaged** count the jobs waiting. A mark beside **Backup & restore** means the backup needs attention.

At the bottom of the menu, **Working as** shows who is using the program. The line above it shows the last backup, for example "Backed up 9 Dec, 2:05 PM, checked", or "No backup yet".

### Keys that save time

- **Ctrl+N** starts a new booking, customer, item or payment on the screen you are on.
- **Ctrl+S** saves the form you are on.
- **Ctrl+B** folds the left menu in and out.

---

## 1. Getting started

### 1.1 First setup (once, about 5 minutes)

The first time the program opens, it shows **Business details**, **Staff names**, **Backup folder** and **Preferences**, one after the other. If you close the window half way, what you typed is kept.

1. In **Business name**, type the name to print on invoices. This is the only box you must fill in.
2. Fill in **Address**, **Phone number** and **Invoice terms and conditions** if you have them. You can add them later in Settings, but **no invoice can be issued until all of them are filled in**.
3. Optional: press **Choose logo file** (PNG or JPG). It is shown on invoices.
4. Press **Next**.
5. On **Staff names**, type a first name in **Add a name** and press **Add name**. Repeat for everyone who uses the program. Press **Next**.
   - You see the names listed. If you press **Next** with no name, you see "Add at least one staff name."
6. On **Backup folder**, press **Choose folder** and pick the folder that your OneDrive or Google Drive program keeps up to date, or a folder on a USB drive. Or tick **Do this later**.
   - You see "Folder is ready." If the folder cannot be used, the program says why. Choose another one.
   - Without a folder, backups stay on this computer only. The owner should read `BACKUP_AND_RESTORE.md` before real use.
7. Press **Next**. On **Preferences**, choose whether to be reminded about equipment due back (**Remind me about equipment due back**), at what time (**Show reminders at**), and whether to **Show a Windows notification**.
8. Press **Finish setup**.
   - You see "Setup is done." and "Add your rental items and food menu to start taking bookings."

If you are moving to a new computer, do not do the setup. Use **Use a backup from another computer** on the first screen instead (see `BACKUP_AND_RESTORE.md`).

Next: add your rental items (section 6) and your food menu (section 5).

### 1.2 Choosing who is working

The names are labels. They show on every record who did it. They are not proof of who someone is, and every person may do everything. <!-- PC-15, PC-19 -->

- If there is one name, the program opens straight away.
- If there are several, the program first asks **Who is working?** Choose your name and press **Continue**.

To change person while the program is open:

1. At the bottom of the left menu, press **Working as** and your name.
2. Choose the other name.
   - You see "Now working as ...".

To add, rename or stop a name, see section 15.

### 1.3 Passwords (optional)

Passwords are **off** unless someone switches them on. A password only says who is working. On a shared computer, anyone who can open Windows can still reach the data.

**Switch passwords on**

1. Open **Settings**, then **Staff and sign-in**.
2. Tick **Ask for a password when the app opens**.
3. For every name, type the password in **Password for (name)** and again in **Repeat the password for (name)**. A password needs at least 6 characters.
4. Press **Switch on**.
   - You see **Write down the recovery code**. This code is shown only once. It is the only way back in if everyone forgets their password.
5. Write the code on paper and keep it outside the office.
6. Tick **I have written the recovery code down and will keep it outside the office**, then press **Done**.
   - If not: without the tick, the program does not let you close this window.

**Signing in afterwards.** Choose your name, type your **Password**, press **Sign in**. After several wrong tries you see "Too many tries. Wait 60 seconds and try again."

**Forgot the password.** Press **Forgot the password?**, type the **Recovery code** and a **New password**, then press **Set new password**.

**Sign out.** Press **Working as**, then **Sign out**.

**Change one person's password.** In **Settings**, **Staff and sign-in**, press **Set password** beside the name. With passwords on, you must also type your own password.

**Switch passwords off.** Untick **Ask for a password when the app opens**, type **Your password**, press **Switch off**.

A restore brings back the passwords that were in use on the day of the backup (see `BACKUP_AND_RESTORE.md`).

---

## 2. The Dashboard

The Dashboard shows what needs a call or an action today. Press any figure to open the list behind it.

**Figures**

- **Today's events**, **Upcoming events** (today and the next 7 days), **Confirmed bookings** (not completed yet).
- **Equipment out now**, **Due back today**, **Overdue equipment**. **Overdue equipment** shows the units still to collect. Units recorded as missing are counted apart, in the small text under the number, for example "units overdue, 3 missing, from 2 bookings".
- **Customers owe**: what customers still have to pay.
- **Income this month**: payments received, before refunds.
- **Expenses this month**: money paid out.
- **Net cash this month**: received, less refunds and expenses. If more was spent than received, the program says so in words.

**Lists**

- **Needs attention**: overdue equipment, missing equipment, equipment due today or soon, bookings **Short of stock**, **Low stock**, and a **Backup** warning. Where a customer must be called, the phone number is on the line ("Call ..."). Press a line to open the booking or page. Press **Show all (number)** to see every line, and **Show fewer** to go back.
- **Today and coming up**: the next 7 days. Press **Open calendar** for more.
- **Customers who owe money**: press a line to open the booking's money page.
- **Recent activity**: the last actions. Press **See activity log** for all.
- **Trends**: four small charts. **Months in the charts** switches between the last 6 and 12 months. Each chart has a button to read it as a table.

**Buttons at the top:** **Add customer**, **Record expense**, **Send out**, **Collect back**, **Record payment** and **New booking**. On a narrow screen the first four are under **More**.

---

## 3. Customers

### 3.1 Add a customer

1. Open **Customers** and press **Add customer**.
2. Type **Name** and **Phone**. These two are required. **Second phone**, **Email**, **Address** and **Internal notes** are optional. The address is printed on invoices. Internal notes are never printed.
3. Press **Save customer**.
   - You see "(name) saved."
   - If the program shows "This may be a customer you already have:", it lists similar customers. Press **Open (name)** to use that customer, or **Save anyway** if this is a different person. Nothing is saved until you choose.

You can also add a customer while taking a booking (section 4.1).

### 3.2 Find and open a customer

- Type in **Search customers** (name, phone or customer number).
- Tick **Owes money** or **Has equipment out** to narrow the list. **Records** switches between active, archived and all customers.
- Press a row to open the customer. The page has the tabs **Bookings**, **Invoices** and **Payments**, and a **Summary** with **Customer owes** and **In credit**.

### 3.3 Change, archive or delete

- **Edit** changes the details. If two people change the same record, the second save is refused with "This record was changed after you opened it. Nothing was saved." Open it again.
- **More**, **Archive** hides a customer from new bookings. **Restore** brings them back.
- **More**, **Delete** works only for a customer with no bookings. Otherwise you see "Customers with bookings can only be archived".

---

## 4. Bookings

A booking records what a customer wants: food, equipment, or both. It starts as a **Draft**.

- A **Draft** reserves no stock. It may be incomplete. Nothing is promised.
- **Confirming** reserves the equipment. An advance payment is **not** needed to confirm.
- A **Confirmed** booking is changed, sent out, collected and paid until it is **Completed** (or **Cancelled**).

The rental price is for the whole event. The number of days never changes it.

### 4.1 Take a booking

1. Open **Bookings** and press **New booking** (or press **Ctrl+N**). To start from a customer, open the customer and press **New booking**.
2. **Customer & event** (step 1):
   - In **Customer**, type a name or phone number and choose the customer. If the customer is new, choose **Add new customer**.
   - Type **Event name or type** (for example "Sample wedding").
   - Choose **Event date**.
   - Fill in **Time needed**. It is not needed for a draft, but it is needed to confirm.
   - Optional: **Event place** (**Same as customer address** copies the address), **Number of guests**, **Transport is needed** and **Delivery details**, **Internal instructions** (for staff, not printed).
3. Press **Next: Food menu**.
4. **Food menu** (step 2). Skip this step for equipment only.
   - Press **Add plate**. Type a **Plate name** (for example "Lunch plate") and **Number of plates**.
   - In **Add food**, type a food name or code and choose it. Repeat for each food on the plate. Change **Portions per plate** if needed.
   - The program shows **Plate price from items**. To use another price, tick **Use an agreed price for this plate** and type **Agreed plate price**.
   - Under the plate you see an "Estimated" cost and profit, or "Cost not set for N items" (section 5.3). These are for the office only.
   - **Add a saved plate** adds a plate you saved earlier in Menu costing.
   - **Food instructions** are for the kitchen and are not printed on invoices.
5. Press **Next: Equipment**.
6. **Equipment** (step 3). Skip this step for food only.
   - Under **Equipment needed from** and **Until**, choose the days. The program says: "Equipment that comes back on a day can go out again that day. The price does not change with the number of days. Rentals are usually 2 to 6 days." So a booking that ends on the 10th and another that starts on the 10th do not clash. Two bookings that both end on the 10th do. <!-- PC-20 -->
   - If the equipment goes out earlier or comes back later than these days, tick **Send out earlier, or collect later, than these days** and fill in **Send out on** and **Collect on**.
   - In **Add rental item**, type an item name or code and choose it. The list shows the price and how many are available on those days.
   - Type the **Quantity** for each item.
   - Beside each line the program shows **Enough** or **Short by (number)**. At the top of the summary, **Stock** shows **Enough stock**, "(number) item(s) short", or "Not checked: choose the days".
   - To add a set the owner made (section 6.5), type its name in **Add equipment set** and choose it. Type the **Number of sets**. The line shows what is in one set, the **Price per set** and the **Total**. Stock is checked for every item in the set: the line shows **Enough**, or which items are short. <!-- PC-32 -->
   - You can book an item both in a set and on its own, for example a set plus 5 more chairs. The extra chairs are charged at the chair price; the chairs in the set are paid for by the set price.
7. Press **Next: Price & review**.
8. **Price & review** (step 4). Check the lists. Press **Change** beside a part to go back to it.
   - **Transport charge**: fill in only if you charge for transport. <!-- PC-23 -->
   - **Add extra charge**: type **What for** and **Amount**.
   - **Discount**: fill in only if you give a discount. <!-- PC-27 --> Under **Discount as**, choose **Amount** or **Percentage**.
     - **Amount**: type the **Discount amount** in rupees. It comes off the total.
     - **Percentage**: type the **Discount percentage**, for example 10 or 12.5 (from 0.01 to 100, with up to two decimals). It comes off the total. The program works out the rupees to the nearest cent. While the booking is a draft, the discount follows the price: if you add food or equipment, the discount changes with it.
     - Then type the **Reason for the discount**, for example "Regular customer". The discount cannot be more than the price.
     - The totals and the booking page show, for example, "Discount 10%".
     - When you confirm the booking, the discount becomes a fixed amount of rupees. It stays that amount even if you change the lines later. After confirming, the page says "Agreed when the booking was confirmed, so it stays." There is no way to lower the price of a confirmed booking.
   - You see the **Total**.
9. To keep it as a draft, press **Save draft** (or **Ctrl+S**).
   - You see "Draft saved as (booking number)."
10. To confirm, press **Confirm booking**.
    - You see "(booking number) confirmed. Stock is now set aside for it." with a **Record payment** button. A booking without equipment says "(booking number) confirmed."
    - If not: a red list "Booking not confirmed. Fix N things:" appears. Press a line to jump to that box. The list shrinks as you fix things. If stock is short, see 4.2.

The booking is saved as a draft the first time you press **Save draft**. You can come back later: open the booking and press **Edit**. A draft keeps the prices it was saved with. If prices changed since, the booking page says "N price(s) changed in the catalogue since this draft was saved. The draft keeps its prices." and offers **Use current prices**.

### 4.2 Not enough stock: warning and accepting it with a reason

Availability is worked out day by day. Two bookings on different days can use the same plates. Only the busiest day counts. Equipment that comes back on the morning of a booking's last day can go out again that day. On that day itself, equipment still out counts as back only once the collection is recorded.

When you press **Confirm booking** and an item is short, the program shows **Not enough stock for N item(s)**. Nothing is saved yet. For each short item it shows **Total stock**, **Already taken**, **Available**, **You asked for** and **Short by**, the **Busiest day**, and the bookings that hold the items, with their customers' phone numbers. Call them or the customer to agree what to do.

Choose one:

- **Change quantity** takes you back to the quantity.
- **Change dates** takes you back to the days.
- **Confirm anyway...** accepts the shortage.

To accept the shortage:

1. Press **Confirm anyway...**. You see "This promises more than you have."
2. Type the **Reason** (for example "Renting the rest from another company"). A reason is required.
3. Press **Confirm with shortage**.
   - You see "(booking number) confirmed with a shortage. It is listed in Needs attention."
   - The booking page shows "Confirmed with a shortage" with the reason, your name and the time.
   - If not: "Stock changed while you were looking. The figures below are new. Nothing was saved." Another booking took stock in the meantime. Read the new figures and decide again.

Accepting a shortage is recorded in the activity log, with the name and the reason. <!-- PC-19, answered 2026-12-11 -->

Accepting a shortage does not create stock. The store can never go below zero, so equipment that is not in the store cannot be sent out (section 7).

### 4.3 Change a confirmed booking

1. Open the booking and press **Edit**.
2. Change the quantities, dates, plates or charges in the four steps.
3. Press **Save changes**.
   - You see "(booking number) saved."
   - If stock becomes short, the same shortage window appears, with **Save anyway...** and **Save with shortage**.

Limits:

- A confirmed booking must keep food or equipment. "A confirmed booking needs food or equipment. To drop everything, cancel the booking."
- Once money, trips or an invoice exist, the customer cannot be changed: "This booking already has payments, trips or an invoice, so it stays with its customer."
- You cannot lower a quantity below what was already sent out, and you cannot remove an item that was already sent.
- If a change makes an issued invoice wrong, the booking shows "This booking changed after its invoice was issued." See section 11.4.

### 4.4 Agreed prices stay after confirmation

After you confirm, each equipment line keeps its agreed price. A plate keeps its agreed price while its food stays the same. You may still change the number of plates. If you try to change a price, the program says:

"The agreed price stays after confirmation. To charge more, add an extra charge"

- **To charge more:** edit the booking and add an extra charge in **Price & review**.
- **To charge less:** the program cannot lower a confirmed price. Agree a discount before you confirm (section 4.1). If you try to change a discount that was agreed at confirmation, the program says "The discount agreed at confirmation stays".
- Prices lowered with the old **Reduce the price** action before 11 December 2026 still count in what the customer owes, and are printed on invoices.

Changing the food menu or the rental price list later never changes a booking that already has them.

### 4.5 Food preparation

Record how far the food is. It decides whether a cancellation may be charged (section 4.7).

1. Open the booking. In the **Food** panel press **Preparation: (stage)**, or press **More**, then **Food preparation**.
2. Under **How far is the food?** choose **Not started**, **Ingredients ordered**, **Cooking started** or **Served**.
3. Press **Save**.
   - Going back to an earlier stage needs a **Reason**: "Reason is missing. Say why the recorded step was wrong."

### 4.6 Complete a booking

1. When the event is over, open the booking.
2. If the button **Mark completed** is available, press it and confirm.
   - You see "(booking number) completed." A completed booking can still be unpaid.
   - If not: the panel **Left to do** lists what blocks it, such as "The food is not marked as served." or "(number) units are still with the customer."
3. To open a completed booking again, press **More**, then **Reopen booking**, and give a reason.

### 4.7 Cancel a booking

**When a charge can be added.** A cancellation charge can be recorded in two cases:

- Equipment was sent out. This counts even if everything came back, and even if the booking has no food, and even if food preparation has not started.
- Food preparation has started (ingredients ordered or cooking started).

If neither is true, nothing is owed (Q21) and the cancel window has no charge box. It says "No charge is possible, because food preparation has not started and no equipment was sent out." For a booking without food it says "No charge is possible, because no equipment was sent out." <!-- Q21, PC-31 -->

1. Open the booking, press **More**, then **Cancel booking**. (The Bookings list also has this under the row's actions.)
2. Type the **Reason**.
3. If money was received, choose what happens to it: **Decide later** (it stays on the booking as **In credit**) or **Record a refund now** (type **Amount paid back**, **Method** and **Date paid back**).
4. Press **Cancel booking**. To go back, press **Keep booking**.
   - You see "(booking number) cancelled."

**When a charge can be added**, the box **Cancellation charge (optional)** appears. Its hint says: "Enter an amount only if you agreed one with the customer. The program adds no charge by itself." Type the amount you agreed. The program never adds one. <!-- PC-14, PC-31 -->

If you agreed no charge, leave the box empty.

Other facts:

- Stock that was not sent out becomes free for other bookings.
- Equipment that is already out stays on the **Collect back** list. Collect it as usual.
- A cancelled booking cannot be opened again. Use **Copy as new booking** on the booking to start a new one with the same content.
- A cancelled draft stays in the records, marked **Cancelled**.

### 4.8 Copy as new booking

Press **More**, then **Copy as new booking**. The copy has the same food and equipment, today's prices, and no dates, money or history.

### 4.9 The Bookings list and the Calendar

- **Bookings** has the tabs **All**, **Drafts**, **Confirmed**, **Upcoming**, **Out now** and **Owes money**, and a search for customer, phone, number or event.
- Each booking shows separate statuses for the booking, the equipment and the payment (section 16).
- **Calendar** shows events, send outs and collections for the month. Press a day to see the list with phone numbers, then **Open** for a booking. Use **Previous month** and **Next month**. You can move with the arrow keys.

---

## 5. Food menu, plates and costing

### 5.1 Food menu

1. Open **Food menu**.
2. Before the first food item, press **Manage categories**, then **Add category**, type **Name in English** and/or **Name in Sinhala**, and press **Save category**.
3. Press **Add menu item** and fill in:
   - **Code** (suggested), **Category**.
   - **English name** and/or **Sinhala name**. At least one is needed. You can search by either.
   - **Serving** (for example "1 portion").
   - **Selling price per serving**.
   - **Cost per serving** (optional): used only for estimates. It is not an expense.
   - **Description** and **Internal notes** (never printed).
4. Press **Save menu item**.
   - You see "(name) saved."
   - If not: the program names each missing box, for example "Category is missing" or "Enter an English name, a Sinhala name, or both."

When you edit a price, the program reminds you: "Bookings already made keep the price they were made with. A new price applies to new bookings."

**Archive** hides food that is no longer sold. **Delete (unused only)** works only for food that was never used in a booking or on a saved plate. Otherwise you see a message with "used in bookings"; use **Archive**.

How Sinhala looks on screen and on paper: **[Check on the office computer]**, with someone who reads Sinhala.

### 5.2 Plates in a booking

See section 4.1, step 4. A plate is a set of food items with a number of plates. Its price is the sum of the items, or an agreed price per plate. <!-- PC-07 -->

### 5.3 Menu costing: estimates only

**Menu costing** shows what a plate costs and what it earns. **These figures are estimates for the office. They are not expenses, they are never income, and they are never printed for customers.** <!-- PC-08 -->

It has three tabs:

- **Item margins**: each food item's selling price, cost, profit and margin. Press the pencil beside a cost to type it in the list. Press **Enter** to save or **Esc** to cancel. Tick **Cost not set only** to find missing costs.
- **Plate calculator**: choose food, **Number of plates**, and optionally **Use an agreed price for one plate**. The right side shows **Per plate** and "For (number) plates": price, cost, profit and margin, each marked **Estimated**.
  - If a food item has no cost, the program says "Cost is not set for (name), so the profit is not complete." and shows **Not complete** instead of a profit. A missing cost is never treated as zero.
  - **Save this plate** keeps it. Type a **Plate name**, press **Save plate**. You see "Plate (name) saved."
- **Saved plates**: the saved plates. Use **Open**, **Archive**, **Restore**.

A saved plate can be added to a booking with **Add a saved plate**. The booking gets a copy. Changing the saved plate later never changes the booking.

---

## 6. Rental items and stock

### 6.1 Add rental items

1. Open **Item categories**, press **Add category**, type the name in English and/or Sinhala, and press **Save category**. You need at least one category before adding items.
2. Open **Rental items** and press **Add item**.
3. Fill in:
   - **Item code** (suggested) and **Category**.
   - **English name** and/or **Sinhala name**.
   - **Quantity owned now**: recorded as opening stock.
   - **Rental price per event**: charged once per event, whatever the number of days.
   - **Replacement price**: charged when an item is lost or damaged. It is not the rental price. Without it you cannot charge for a lost or damaged item.
   - **Low-stock warning**: warns when fewer than this are available today. Leave empty for no warning.
4. Press **Save item**.
   - You see "(name) saved."

### 6.2 Read the item list

Columns: **Total owned**, **In store**, **Out with customers**, **Damaged**, **Price per event**, and a **Status** (**Active**, **Archived**, **Low stock**). Tick **Low stock only** or **Show archived** to filter.

Open an item for four tabs: **Details**, **Stock** (with the full **Stock history**), **Availability** and **Bookings**. On **Availability**, choose **From** and **Until** and press **Check** to see how many are available for those days. It also shows the next 6 weeks.

If confirmed bookings need more than you own, the item page shows "Confirmed bookings need more than you have." with the customers to call.

### 6.3 Adjust stock by hand

Use this for buying, counting, damage in the store and repairs. Trips and losses adjust stock by themselves.

1. Open the item and press **Adjust stock** (or use **Actions**, **Adjust stock** in the list).
2. Under **What happened?** choose one of:
   - **New stock bought**
   - **Count correction: more**
   - **Count correction: fewer**
   - **Damaged in the store**
   - **Repaired**
   - **Damaged units thrown away**
   - **Sold or given away**
3. Type the **Quantity**.
4. Type a **Reason**. It is required for everything except **New stock bought**.
5. Press **Save adjustment**.
   - You see "Stock saved for (item)."
   - If not: for example "Only 20 are in store". Physical stock never goes below zero.

### 6.4 Archive or delete an item

**Archive** hides an item. **Delete** works only for an item that was never used ("Used items are archived so history stays correct.").

### 6.5 Equipment sets <!-- PC-32 -->

A set is rental items you rent together at one price, for example "Set 1: 10 chairs, 2 buffet tables, 1 buffet set". You decide the price of a set; it does not have to be the price of the items added up.

1. Open **Equipment sets** (under **Equipment** in the left menu) and press **Add set**.
2. Type the **Set name** (and, if you like, a **Sinhala name**).
3. Type the **Price of one set, per event**. Like every rental price, the number of days does not change it. Below it you see what the same items would cost one by one.
4. In **Add rental item to the set**, choose each item and type how many are in one set.
5. Press **Save set**.
   - You see "(set name) saved."
   - If not: for example "Add at least one rental item to the set." or "There is already a set called ...".

To change a set, press its name or **Actions**, **Edit**. Bookings that already have the set keep the items and price they were made with. **Archive** hides a set from new bookings; bookings that have it keep it. **Restore** brings it back.

On a booking, the set is one line with its price. Stock, sending out, collecting and missing or damaged units are still per item: send out and collect the chairs and tables as usual. A lost or damaged item from a set is charged at that item's replacement price. On the invoice the set is one line with only its name, the number of sets, the price and the amount. Its contents are not listed. The booking pages still show them. Once the customer says yes, the set price stays as agreed, like every price.

---

## 7. Send equipment out

Equipment can leave in several trips. Send what is in the store now and the rest later.

1. Open **Send out**. The tabs are **Due today**, **Next 7 days** and **All waiting**. Each row says **Enough in store** or **Short in store**.
2. Press **Send out** on the booking. (You can also press **Send out** on the booking page.)
3. Check **Date**, **Time** and **Sent by** (choose a name, or **Someone else...**). **Vehicle or transport** and **Notes** are optional.
4. In the table, type the number in **Sending now** for each item. **All** fills the most that can go. **Send everything that is left** fills every line.
5. Press **Send out these items**.
   - You see "(trip number) saved: (number) units sent out. (number) still to send."
   - A green message offers **Print dispatch note**.
   - If not: see below.

**Warning about another booking.** If this trip leaves too few of an item for another booking that must go today, a line appears: "Leaves too few for (booking number) ((number)), due to go today". It is only a warning. Staff decide who gets what. You can still save.

**What the program refuses**

- "Enter a quantity for at least one item."
- "Only (number) are in the store. Send those now and the rest on another trip." The store can never go below zero, even after accepting a shortage.
- "Only (number) are still to send. To send more, change the booked quantity."

What you typed stays on the screen so you can correct it.

**Print the dispatch note.** Press **Print dispatch note** after saving, or open **Trips so far** on the page and use **Actions**, **Print dispatch note**. You see **Dispatch note for (trip number)** with **Print** and **Save as PDF**. Whether it prints well on the real printer: **[Check on the office computer]**.

**Correct a trip.** In **Trips so far**, **Actions**, **Correct this trip**. Type what the trip should have said and a **Reason**, then press **Save correction**. The original stays in the records with a linked correction.

---

## 8. Collect equipment back

1. Open **Collect back**. The tabs are **Overdue**, **Due today**, **Next 7 days** and **All out**. The page opens on the first of these that has something in it, so overdue equipment is never hidden behind another tab.
2. Press **Collect back** on the booking.
3. Check **Date**, **Time** and **Collected by**.
4. For each item type how many came back in **Good** condition and how many are **Damaged**. **Everything came back in good condition** fills all lines.
5. If this is the last time the customer returns anything, tick **This is the last collection: anything not handed back is missing**. Then check **Return or pay by**: the date by which the customer must return the rest or pay.
   - Leave the box unticked if more will come back on another trip.
6. Press **Record collection**.
   - You see "Collection saved: (number) collected, (number) still out."
   - If you ticked the last collection and units are missing, you see "(number) units missing. Return or pay by (date). Nothing is charged by itself." For now the deadline is 1 day after the collection unless you change it in Settings, **Reminders**. <!-- PC-21 -->
   - If units came back damaged, you see "A charge at the replacement price is proposed. Confirm or waive it in Missing & damaged."

**What the program refuses**

- "Enter what came back for at least one item."
- "Only (number) are still out. The rest may belong to another booking of this customer."

The table shows **Missing** and **Charge** for each line while you type. They are previews. The program decides what is recorded.

If equipment is not back by the return date, the booking shows **Overdue** and the Dashboard lists it with the customer's phone number. Missing units with a deadline show as **Missing**, not **Overdue**.

---

## 9. Missing, damaged and lost equipment

Open **Missing & damaged**. It lists every unit that did not come back in good condition, until it is settled. The tabs are **Missing**, **To decide** and **Settled**. The page opens on **Missing**, or on **To decide** when nothing is missing.

A unit is charged at its **full replacement price**, and only **once** for each incident. Nothing is charged by itself: staff confirm every charge. <!-- PC-22 -->

Open a row's **Actions** menu to see what applies.

### 9.1 Missing units

A unit is **Missing** after a last collection in which it was not handed back.

- **Mark returned**: the customer brought it back later. Fill in **Back in good condition**, **Back damaged** and **Date returned**, then press **Mark returned**. The units go back into stock.
- **Confirm lost and charge**: the unit is lost and the customer pays the replacement price. Type **Units lost** and a **Reason**. You see the amount, for example "Charge: 6 x LKR 200.00 = LKR 1,200.00". Press **Confirm lost and charge**.
  - You see "(number) units confirmed lost and charged to (booking number)."
  - If the item has no replacement price: "The replacement price is not set. Set it in the item first." Use **Set price in the item**.
- **Confirm lost without charge**: the stock count goes down and the customer is not charged.
- **Confirm lost, charge later**: the stock count goes down and you decide on the charge later under **To decide**.

Only staff turn a missing unit into a lost one. The program never does it because of a date.

### 9.2 Damaged units

Damaged units appear under **To decide** with **Charge to decide**.

- **Confirm charge**: adds the replacement price once to what the customer owes. Press **Confirm charge** again in the window. You see "Charge added to (booking number)."
- **Do not charge**: asks for a **Reason**. The record stays, marked **Not charged**.
- **Mark repaired**: type **Units repaired**; they go back into the store.
- **Write off**: type **Units to throw away**; the stock count goes down for good.

A damaged unit stays damaged until you repair or write it off. Repairing or writing off does not change the money.

### 9.3 Found items

When a lost unit is found again:

1. Open the row's **Actions**, then **Item found**.
2. Type **Found in good condition** and **Found damaged**, and a **Reason** such as "Found in the kitchen".
3. Press **Record found**.
   - You see "Found. A credit of LKR (amount) was added to (booking number)."

Only units found in **good condition** are credited. Units found damaged stay charged, because damage is charged at the full price. The original charge stays in the records. A refund is only recorded if you do it yourself (section 10.4).

### 9.4 Reduce charge

If a charge was too high, or you decide to take part of it back:

1. Open the booking, go to the **Money** tab.
2. In **Charges and credits after confirming**, press **Reduce charge** beside the charge.
3. Type **Reduce by** (the most you can take off is what still counts) and a **Reason** such as "Only a small scratch".
4. Press **Reduce charge**.
   - You see "(charge number) reduced by LKR (amount)." and a new line "Charge reduced: (charge number)".

The charge stays in the records with the credit beside it. No money is paid back.

---

## 10. Payments, refunds and credit

Money comes in as **payments**. An invoice is a bill, not a payment. Only payments you record count as money received. No advance or deposit is needed to confirm a booking.

### 10.1 Record a payment (an advance or an instalment)

1. Open the booking and press **Record payment**. Or press **Record payment** on the Dashboard or on **Payments**, and then choose the **Booking**.
2. Type **Amount received**. **Use this amount** fills in what the customer owes.
3. Check **Date received**. It cannot be in the future.
4. Choose the **Method**: **Cash**, **Bank transfer** or **Cheque**.
   - For a transfer you may type a **Transfer reference**.
   - For a cheque you must type the **Cheque number** and the **Bank**.
5. Press **Record payment**.
   - You see "Payment of LKR (amount) recorded for (booking number). Customer owes LKR (amount)." (or "Paid in full").

A booking can be paid in several instalments. You see "After this payment: ..." before you save.

### 10.2 Someone pays more than is owed

If the amount is more than the customer owes, the program says "This is LKR (amount) more than the customer owes." and asks you to tick **Keep the extra (amount) as credit on this booking**, or to enter a smaller amount. After you keep it, the booking shows **In credit**.

### 10.3 Customer credit

**In credit** means the customer has paid more than the booking charges. Credit stays on that booking. It is not taken off what the customer owes on another booking. The **Customer balances** report shows credit and debt separately. To give credit back, record a refund (10.4).

### 10.4 Refund

A refund is money you pay back to the customer. The price stays the same, so what the customer owes goes up by this amount. A refund never lowers the price. To give a customer a lower price, agree a discount before you confirm the booking (section 4.1).

1. Open the booking, press **More**, then **Record refund**. (Or press **Record refund** on **Payments**.)
2. Read the note at the top: "A refund is money you pay back to the customer. The price stays the same, so what the customer owes goes up by this amount."
3. Type **Amount paid back**, **Date paid back**, **Method** and a **Reason**.
4. Press **Record refund**.
   - If not: "Refund is more than the LKR (amount) received. Enter a smaller amount."

There is no "Reduce the price" action any more (the client decided on 11 December 2026 that only a discount is needed). A price reduction recorded before that date still counts in what the customer owes and is printed on invoices. To take back part of a replacement or cancellation charge, use **Reduce charge** (section 9.4).

### 10.5 Reverse a payment (for example a returned cheque)

1. Open **Payments**, or the **Money** tab of the booking.
2. On the payment's row, open **Actions**, then **Reverse payment**.
3. Type the **Reason** (for example "The bank returned the cheque") and press **Reverse payment**.
   - You see "(entry number) reversed." What the customer owes goes up by that amount.
   - The original payment stays in the list, marked **Reversed**, with the reversal beside it. In reports the reversal shows in the month it was made.

A reversal cannot be reversed again. To bring the money back, record a new payment. A refund can be reversed in the same way (**Reverse refund**).

A cancelled booking that still owes money, for example after a returned cheque, can take a payment. One that owes nothing cannot.

### 10.6 The Payments page

**Payments** lists every payment and refund, with filters for dates, method and type (**Payments**, **Refunds**, **Reversals**). The **Totals** line at the bottom shows **Payments received**, **Refunds paid** and **Net received**, and under **Totals** the dates they cover ("All dates" when no dates are chosen). The totals follow the filters.

---

## 11. Invoices

Issuing an invoice gives it a number. An issued invoice can never be edited. If it is wrong, you void it, revise it, or add a supplementary invoice. **Issuing an invoice is not income. Only payments are income.**

### 11.1 Before the first invoice

Open **Settings**, then **Business**, and fill in **Business name**, **Address**, **Phone number** and **Invoice terms and conditions**. Otherwise the preview says "Cannot issue yet. Not set yet: ... Add them in Settings, then come back." (A logo is optional.)

### 11.2 Issue an invoice

1. Open **Invoices**. The tab **Ready to bill** lists confirmed bookings without an invoice.
2. Press **Preview invoice** on the booking.
   - You see "Preview. This invoice has no number yet. The number is given when you issue it." and the invoice as it would print. Opening the preview changes nothing.
3. Press **Issue invoice**.
4. The program asks **Issue this invoice?** and says "An invoice number is given now. An issued invoice cannot be edited." Press **Issue invoice**. (**Not yet** goes back.)
   - You see "(invoice number) issued. Print it or save it as a PDF now."
   - If not: "The booking changed after this preview was opened. Nothing was issued. Check the new preview." Press **Reload preview**.

An invoice shows the booking's food, equipment, transport and extra charges, a discount if there is one, the business details and the terms. An equipment set is one line with its name, the number of sets, the price and the amount. Its contents are not listed. A discount line says "Discount 10%" while the amount is still that share of the price, and otherwise just "Discount". The invoice never shows costs, profit or internal notes.

### 11.3 Print or save as PDF

- **Print** opens the Windows print window. You see "Sent to the printer." If the window was closed, you see "Nothing was printed."
- **Save as PDF** opens a Windows window where you choose the folder and name. You see "Saved (file name)." with **Show in folder**.

Invoices print on **A4**. Set the office printer to A4 in Windows, and choose the printer in the print window each time. The program cannot choose it for you. **[Check on the office computer]**: the printer, A4 paper, and how Sinhala names print.

### 11.4 Revise an invoice (a mistake, or the booking changed)

When the booking changed after the invoice was issued, the invoice shows **Needs revising**.

1. Open the invoice. Press **More**, then **Revise invoice**.
2. Check the preview. It says "It would replace (invoice number)." Press **Void (invoice number) and issue a new one**.
3. Type the **Reason** and press **Void and reissue**.
   - You see "(old number) voided. (new number) issued."
   - The old invoice stays in the list, marked **Void**. Its number is never used again. Payments are not affected.

If the invoice has a supplementary invoice, revise the first invoice. The revision replaces both.

### 11.5 Add a supplementary invoice (charges after the first invoice)

For example a replacement charge that came after the invoice was issued.

1. Open the invoice. Press **More**, then **Add supplementary invoice**.
2. Press **Issue supplementary invoice** and confirm. The new invoice has its own number and says which invoice it adds to. It shows only the new charges.
   - If not: "There are no new charges since (invoice number)." or "The booking itself changed after (invoice number). Revise the invoice instead."

### 11.6 Void an invoice

1. Open **Invoices**, **Issued**, find the invoice, and open **Actions**, then **Void invoice**. (Or open the invoice and press **More**, **Void invoice**.)
2. Type the **Reason** and press **Void invoice**.
   - You see "(invoice number) is void." It moves to the **Void** tab.

A void invoice does not change any payment. An invoice cannot be voided while a supplementary invoice refers to it: revise the first invoice instead.

### 11.7 Invoice numbers

Numbers are given in order when invoices are issued and only go up. To change the next number, see section 15.3.

### 11.8 Quotation (a price offer before the customer says yes) <!-- PC-29 -->

A quotation shows the customer what the booking costs. It is not an invoice. It has no invoice number, no payments and no balance. Making one records nothing and uses no number. It works for a **draft** or a **confirmed** booking. It does not work for a cancelled or completed booking.

1. Open the booking and press **More**, then **Quotation (print or PDF)**.
   - A window "Quotation for (booking number)" shows the document. It has the title **Quotation**, the booking number, today's date, the food, equipment, sets, transport, extra charges and discount, and one **Total**.
   - A draft says "This is a quotation, not an invoice. The equipment is reserved only when the booking is confirmed."
   - A confirmed booking says "This is a quotation, not an invoice. The booking is confirmed and these prices are agreed."
2. To print, press **Print**. You see "Sent to the printer." If the window was closed, you see "Nothing was printed."
3. To keep a file, press **Save as PDF** and choose the folder. The file name starts as `Quotation-(booking number).pdf`.
4. Press **Close**.

If not:

- "There is nothing to quote for (booking number) yet. Add food or equipment first." Add food or equipment to the booking.
- "The quotation was not made. Add the ... in Settings first." The business details are missing. See section 11.1.

The quotation uses the same A4 layout as the invoice. **[Check on the office computer]**: the printer and how it looks on paper. The program does not send the quotation to the customer.

---

## 12. Expenses

Expenses are general business costs, such as vegetables, gas and transport. They are **not linked to any booking**.

### 12.1 Record an expense

1. Open **Expenses** and press **Record expense** (or **Ctrl+N**).
2. Choose the **Category**. To add one, choose **Add new category...**.
3. Type the **Description** and **Amount**.
4. Choose **Paid by**: **Cash**, **Bank transfer** or **Cheque**. This is required.
5. Check **Date paid**. It cannot be in the future. **Reference** (receipt or bill number) and **Notes** are optional.
6. Press **Record expense**.
   - You see "Expense of LKR (amount) recorded."
   - If not: the program names the missing box, for example "Paid by is missing."

The top of the page shows "This month LKR (amount) across (number) expenses".

### 12.2 Correct a mistake

An expense is never edited or deleted.

1. On the expense's row, open **Actions**, then **Correct**.
2. Change the details and type the **Reason**.
3. Press **Save correction**.
   - You see "(old number) corrected. The new entry is (new number)."
   - The old entry stays, marked **Reversed**. A **Reversal** entry and a **Correction** entry appear beside it.

If the expense is from an earlier month, the correction is dated today, so the earlier month stays as it was reported.

### 12.3 Reverse an expense

On the row, **Actions**, **Reverse**, type the **Reason**, press **Reverse expense**. It no longer counts as money spent. An entry that was already reversed cannot be corrected or reversed again.

### 12.4 Categories and exports

- **Categories** lists the categories: **Rename**, **Archive**, **Restore**, and **Delete** (only for a category with no expenses).
- **Export to Excel** and **Save as PDF** save exactly what the list shows (section 13.4).

---

## 13. Accounting, reports and Excel

### 13.1 Accounting

Open **Accounting**. It says: "These figures come from payments received and expenses paid. They are not an audited profit and loss statement." The tabs are:

- **Monthly summary**: **Cash** (**Payments received**, **Less: refunds paid**, **Less: expenses paid**, **Net cash result**) and **Not cash** (**Invoiced this month**, **Estimated food profit**). Use **Previous month**, **Next month** and **This month**. Invoiced money is not income until it is paid. The food profit is an estimate and is not part of the cash result.
- **Income ledger**: every payment received, and payments that were reversed.
- **Expense ledger**: every expense paid, and expenses that were reversed.
- **Cash book**: cash in, cash out and the balance after each entry, with **Opening balance** and **Closing balance**. Only cash entries are in it. Bank transfers and cheques are not. Cash that was there before the program is not included.
- **Customers owe**: bookings not paid in full, with past and upcoming events apart.
- **Refunds and reversals**: money paid back, and cancelled entries with their reasons.

### 13.2 Reports

Open **Reports** and choose a report on the left:

Monthly income, Monthly expenses, Monthly net cash, Outstanding payments, Customer balances, Bookings, Equipment rented, Available stock, Overdue returns, Damaged and lost equipment, Menu costing and estimated profit (marked **Estimated**), Payment methods.

Choose the **Period** and other filters. Press a column heading to sort. The notes under the table explain what is counted. If a report has more than 500 rows, the screen shows the first 500 and says so. The totals, Excel and PDF contain all rows.

### 13.3 Which figures are cash

Payments received, refunds and expenses are counted on the day the money moved. Invoices, estimated profit and "rent agreed" are not cash.

### 13.4 Export to Excel or PDF

1. Open the report, the accounting tab or the expense list you want.
2. Press **Export to Excel** or **Save as PDF**.
3. In the Windows window, choose a folder and a file name. Choose a normal folder such as Documents. The program will not save into its own records folder.
   - You see "Saved (file name)." with **Show in folder**.
   - If you close the window without choosing, nothing happens and no message is shown.

The screen, the Excel file and the PDF come from the same report with the same filters, so they agree. Excel files and PDFs are not part of the backup. Keep your own copies if you need them. **[Check on the office computer]**: opening the Excel file in the office's Excel, and printing a report PDF.

---

## 14. Activity log

Open **Activity log**. It lists who did what, when and why. Nothing here can be changed.

- It starts with the last 7 days. Change **Dates**, **Who**, **Area**, or search by text or number.
- Tick **Overrides and corrections only** to see shortage overrides, reversals, corrections and reductions with their reasons.
- Press a row for **What happened**: who, when, which record, the reason, and what changed. The record link opens the booking, customer or item.

---

## 15. Settings and staff

Open **Settings**. Each section has its own **Save changes** button (**Ctrl+S**). The sections are **Business**, **Invoices**, **Reminders**, **Stock**, **Backup**, **Staff and sign-in** and **Printing**.

### 15.1 Business

**Business name**, **Address**, **Phone number**, **Invoice terms and conditions** and the **Logo** (**Choose logo file** or **Change logo file**, **Remove logo**; PNG or JPEG, up to 2 MB). A warning shows while the address, phone or terms are empty.

An invoice that was already issued keeps the logo and details it had.

### 15.2 Reminders and stock

- **Remind me before equipment is due back**: 0 to 14 days. Equipment due today and overdue equipment is always shown.
- **Return or pay by, for missing equipment**: the days given to a customer after a last collection with missing units. <!-- PC-21 -->
- **Show reminders at**: the time of day.
- **Show a Windows notification**: notifications show only while the program is open. Missed reminders show on the Dashboard when the program starts. Whether Windows actually shows the notification: **[Check on the office computer]**.
- **Warn about low stock**: the limit is set on each rental item.

### 15.3 Invoices

- **Next invoice number**: press **Change**, then type **Prefix** and **Next invoice number**, then press **Save numbering**. Numbers only go up. Use this after a restore on another computer if later invoices are already with customers. A number already used is refused: "... is already used".
- **Currency label** (for example LKR) is shown before every amount.
- There is no discount setting. A discount is given on the booking itself, on **Price & review** (section 4.1). <!-- PC-27 -->

### 15.4 Backup

See `BACKUP_AND_RESTORE.md`.

### 15.5 Staff names

Open **Staff and sign-in**.

- **Add a name**: type the name (add an initial if two people share a first name) and press **Save name**.
- **Rename**: changes the name on the list. Old records keep showing the name they were made under.
- **Stop using**: the name is no longer offered when choosing who is working. Records made under it keep it. Press **Stop using this name** to confirm. **Use again** brings it back.
- A name is never deleted, so the history stays complete.

### 15.6 Printing

Invoices print on A4 paper. Set the office printer to A4 in the Windows printer settings. Choose the printer in the Windows print window each time. To keep a copy without printing, use **Save as PDF**.

---

## 16. Words used in the program

| Word | Meaning |
|---|---|
| Draft | A booking the customer has not confirmed. It sets no stock aside. |
| Confirmed | The customer confirmed. Stock is set aside. |
| In progress | A confirmed booking that has equipment sent out or food preparation recorded. |
| Completed | The event is over and equipment is settled. The customer can still owe money. |
| Cancelled | The booking was cancelled. It cannot be opened again. |
| Agreed price | The price for a line or a plate, fixed when the booking is confirmed. |
| Shortage / Short by | The booking needs more of an item than is available on those days. |
| Available | Units you own, less the busiest day's demand. Not the total of all bookings. |
| Total owned | Units the business owns, including those out with customers. |
| In store | Units in the store and ready. |
| Out with customers | Units sent out and not yet collected. |
| Not sent, Partly sent, With customer, Partly collected, All settled | Where the equipment of a booking stands. |
| Overdue | Equipment is not back by the return date. |
| Missing | Units not handed back at the last collection. Nothing is charged by itself. |
| Damaged | Units that came back broken. They stay damaged until repaired or written off. |
| Lost | Missing units that staff confirmed as lost. |
| Written off | Damaged units thrown away. They leave your stock. |
| Replacement price | The price of a new item. Charged in full, once for each lost or damaged incident. |
| Replacement charge | The amount added to what the customer owes for a lost or damaged unit. |
| Charge to decide | A damage charge that staff have not yet confirmed or waived. |
| Not charged | Staff decided not to charge. |
| Unpaid, Part paid, Paid | How much of the booking is paid. |
| Nothing to pay | The booking has nothing to charge. |
| In credit | The customer has paid more than the booking charges. |
| Advance | A payment made before the event. Not required. |
| Instalment | One of several payments for the same booking. |
| Refund | Money paid back to the customer. |
| Discount | An amount or a percentage taken off the total before the booking is confirmed. A percentage follows the price while the booking is a draft. At confirmation it becomes a fixed amount. |
| Quotation | A printed or saved price offer for a draft or confirmed booking. It is not an invoice and has no number. |
| Reduce charge | Take back part or all of a replacement or cancellation charge. No money moves. |
| Reversed / Reversal | A wrong entry cancelled by a new entry. Both stay in the list. |
| Correction | A new entry that replaces a wrong one. |
| Issued, Void, Needs revising | Invoice states. Void invoices stay in the list. Needs revising means the booking changed after the invoice. |
| Supplementary invoice | An extra invoice for charges that came after the first invoice. |
| Estimated | A figure worked out for the office. Not an expense, not income, not printed for customers. |
| Cost not set | No cost was typed for a food item. It is never treated as zero. |
| Archive | Hide something that is no longer used. The history stays. |
| Safety copy | A backup the program makes just before a restore or an upgrade. |

---

## 17. When something goes wrong

Nothing in the program deletes your records when a message appears. Most messages say "Nothing was changed" or "Nothing was saved".

| What you see | What it means | What to do |
|---|---|---|
| "Booking not confirmed. Fix N things:" with a list | Some details are missing. | Press each line. It jumps to the box. Fix and press **Confirm booking** again. |
| **Not enough stock for N item(s)** | Other bookings use the stock on those days. | Section 4.2. |
| "Stock changed while you were looking. The figures below are new. Nothing was saved." | Another booking took the stock. | Read the new figures and choose again. |
| "(Record) was changed after you opened it. Nothing was saved. Open it again to see the latest details." | Someone saved the record while you had it open. | Press **Reload**, or open it again. Your typing is lost, so type it again. |
| "The agreed price stays after confirmation. To charge more, add an extra charge" | Prices are fixed after confirmation. | Section 4.4. |
| "The discount agreed at confirmation stays" | A discount cannot be changed after confirmation. | Section 4.4. |
| "There is nothing to quote for (booking number) yet. Add food or equipment first." | The booking has no lines. | Add food or equipment, then ask for the quotation again (section 11.8). |
| "The quotation was not made. Add the ... in Settings first." | The business details are incomplete. | Fill them in under **Settings**, **Business** (section 11.1). |
| "A confirmed booking needs food or equipment. To drop everything, cancel the booking." | You removed all lines. | Keep a line, or cancel the booking. |
| "This booking already has payments, trips or an invoice, so it stays with its customer." | The customer cannot change any more. | Cancel and make a new booking if it is the wrong customer. |
| "Nothing is owed when a booking is cancelled before food preparation starts and before any equipment is sent, so no charge can be added." | No cancellation charge is possible yet. | Cancel without a charge. |
| "Only (number) are in the store. Send those now and the rest on another trip." | The store has fewer than you typed. | Send what is there. Send the rest later. |
| "Only (number) are still to send. To send more, change the booked quantity." | You typed more than the booking has left. | Type less, or edit the booking. |
| "Only (number) are still out. The rest may belong to another booking of this customer." | You typed more than is out. | Type the right number. Check the other booking. |
| "Enter a quantity for at least one item." / "Enter what came back for at least one item." | Every quantity is 0. | Type a number. |
| "The replacement price is not set. Set it in the item first." | A charge needs a replacement price. | Open the item and fill in **Replacement price**. |
| "This is LKR (amount) more than the customer owes. Keep the extra as credit, or enter a smaller amount. Nothing was saved." | The payment is more than the balance. | Tick the box to keep the extra as credit, or type less. |
| "Date cannot be in the future." / "Record money on the day it moves." | The date is after today. | Use today or an earlier day. |
| "Refund is more than the LKR (amount) received. Enter a smaller amount." | You cannot pay back more than was received. | Type a smaller amount. |
| "This entry is a reversal. To bring the money back, record a new payment." | A reversal cannot be reversed. | Record a new payment. |
| "Cannot issue yet. Not set yet: ..." | The business details are incomplete. | Press **Open Settings** and fill them in. |
| "The booking changed after this preview was opened. Nothing was issued. Check the new preview." | The booking changed while you looked at the preview. | Press **Reload preview** and check. |
| "(Invoice number) already covers this booking. Revise it, or add a supplementary invoice." | A booking has one invoice at a time. | Section 11.4 or 11.5. |
| "This invoice does not match what was stored when it was issued. Do not use it." | A serious fault. | Do not use the invoice. Contact TriVista Labs. A restore may be needed. |
| "Nothing was printed. The print window was closed, or the printer did not take it." | Printing did not happen. | Try again. Check the printer in Windows. **[Check on the office computer]** |
| "Too many tries. Wait 60 seconds and try again." | Wrong password too often. | Wait, then try again. Use the recovery code if the password is forgotten. |
| "The program is opening or closing the records. Wait a moment and try again. Nothing was changed." | The program is busy. | Wait a moment and try again. |
| "The program is already open in another Windows account on this computer. ..." | Another Windows user has the program open. | Ask them to close it, then try again. |
| "Could not load ..." with **Try again** | A list or page failed to load. | Press **Try again**. If it comes back, write down the words and contact TriVista Labs. |
| A message with a **reference number** | The program found a fault it did not expect. | Write down the number and what you were doing. Contact TriVista Labs. |
| "The business data could not be opened" | The records are missing or damaged. | Do not reinstall the program. Follow `BACKUP_AND_RESTORE.md`. |
| "Backup needs attention" | A backup is old, failed or missing. | Open **Backup & restore** and follow `BACKUP_AND_RESTORE.md`. |

---

## 18. What this guide could not confirm

These parts could not be checked from the program's code and tests. Check them on the office computer before relying on them.

- Printing invoices, dispatch notes and report PDFs on the real printer, and A4 paper.
- How Sinhala names look on screen and on paper.
- Windows notifications for reminders.
- Opening the Excel files in the office's Excel.
- The program on the office computer's screen size and scaling (125% and 150% were not tested).
- Any step in this guide done by a person who is not a developer. The steps come from the program and its tests.

Business rules that are still provisional until the business confirms them: who may accept a shortage (any staff name), the deadline for missing equipment (1 day), damage charged at the full replacement price after staff confirm it, transport as a note with an optional charge, when an invoice is issued (staff choose), the low-stock number for each item, and when return reminders appear.
