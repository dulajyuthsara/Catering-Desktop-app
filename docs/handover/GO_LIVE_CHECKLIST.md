# Go-live checklist: Lakshitha Catering & Event Rental

For TriVista Labs and the owner, **before real records are entered**. Do the steps in order. Tick each box and write the date and who did it.

**Rule for the whole list.** The client's lists, prices, names and the logo are typed into the program. They are never put into the project's repository, which is public. Do not email them to people who do not need them.

**Status when this was written (9 December 2026).** The program is built, and tested by machine on a development computer. It has not been installed on the office computer. Steps marked **[Not yet verified]** depend on that first installation. Items marked **provisional** use a safe choice that the client has not yet confirmed.

Contact: TriVista Labs. Email contact@trivistalabs.lk, phone 0781149001, 35 Edward Ln, Colombo 03, Sri Lanka.

---

## 1. Questions that must be answered first

Do not enter real records until the owner has answered these, or has agreed in writing to the program's temporary choice. The questions in plain words are in `docs/CLIENT_CONFIRMATIONS.md`. The register is `docs/ai/PENDING_CONFIRMATIONS.md`. Only the project owner closes an item there.

**Answer these first, in this order**

These three are answered (by the project owner, on 2026-12-09). Tick each once you have read it with the owner.

- [ ] **PC-25. Windows accounts.** One office computer, one Windows account shared by the staff. The program keeps the records in `C:\ProgramData\Lakshitha Catering` (ADR 0005). Only one person at a time can have it open. Manual check M-11 (a second Windows account can save) is optional and needed only if a second account is ever added.
- [ ] **PC-31. Cancelling after equipment was sent out.** A cancellation charge may be recorded once any equipment was sent out (even if it all came back, and also for equipment-only bookings), or once food preparation has started. Before both, nothing is owed (Q21) and the cancel window offers no charge. Staff type the agreed amount. The program never adds one.
- [ ] **PC-27. Discounts.** Answered by the client on 2026-12-10 and 2026-12-11. On Price & review, under **Discount as**, staff choose **Amount** or **Percentage**, and type a reason. A percentage follows the price while the booking is a draft. Once the customer confirms, the discount amount is fixed and stays. There is no **Reduce the price** after confirming (removed: the client wants only a discount). A refund never lowers the price.

**Every other item that is marked "Before deploy: Yes" in the register**

- [ ] PC-01, PC-02, PC-03: rental items, quantities, rental prices. See section 5.
- [ ] PC-04: replacement price of each item. Is it the price of a new item?
- [ ] PC-05: the low-stock number for each item, and what "low" means.
- [ ] PC-06, PC-07, PC-08: the food menu, selling prices, costs.
- [ ] PC-10, PC-11, PC-12: logo, business address, phone, terms and conditions, a sample of the current bill.
- [ ] PC-13: when reminders appear, and how the boss sees them. Provisional: the Dashboard, and a Windows notification at 08:00 while the program is open.
- [ ] PC-14: what a customer owes if they cancel after vegetables are ordered or cooking starts. Provisional: nothing by itself, staff type any agreed amount. (After equipment was sent out: see PC-31 above.)
- [ ] PC-15: separate sign-ins? Provisional: names only. See section 4.
- [ ] PC-16, PC-17: OneDrive or Google Drive, and how long to keep backups.
- [ ] PC-18: what "accounting records" means, and which unpaid bookings count as "owed".
- [x] PC-19: who may accept a shortage. Answered by the client on 2026-12-11: the owner is the only user ("Owner only, he do everything"). Any name may accept it, with a reason.
- [ ] PC-20: answered by the client on 2026-12-11. Equipment that comes back on a day can go out again that day. Nothing to decide; read the note under the dates in step 3 of a booking with the owner.
- [ ] PC-21: the deadline for missing equipment. Provisional: 1 day after the last collection, a setting.
- [ ] PC-22: damaged but repairable equipment. Provisional: the full replacement price, confirmed by staff.
- [ ] PC-23: is transport a note, a charge, or both? Provisional: both.
- [ ] PC-24: when the bill is issued, and charges found after the event. Provisional: staff choose when, and later charges go on an extra invoice.
- [ ] PC-26: should backups be locked with a password? Provisional: no. Known issue KI-03.
- [ ] PC-28: delivery date and year, training dates, price for the added features. The project owner handles this with the client.
- [ ] PC-30: items out, open bookings and unpaid money at go-live. The method in section 6 is confirmed (answered by the project owner on 2026-12-09). The client still has to give the facts on the day.

**Not needed before go-live:** PC-09 (ingredient costing) is not built. PC-29 (quotations) was answered by the client on 2026-12-11 and is built: a draft or confirmed booking has **More**, **Quotation (print or PDF)**. PC-32 (the invoice shows only the set name) was answered the same day and is built.

Record each answer in the resolution log in `docs/ai/PENDING_CONFIRMATIONS.md` (the project owner does this).

---

## 2. Install and check the computer

- [ ] The program is installed with `docs/user/INSTALLATION_GUIDE.md`. SmartScreen warning seen and noted (M-14). **[Not yet verified]**
- [ ] The installed version number is written down: ____________
- [ ] `--self-test` result is saved and says `"ok":true` with 8 checks (`INSTALLATION_GUIDE.md`, section 6).
- [ ] The program opened from the Desktop shortcut, closed, and opened again.
- [ ] Optional (M-11): only if a second Windows account is ever added, check that it can open the program after the first closes it, and can save a change.
- [ ] The computer is **not** using OneDrive, Google Drive or another synced folder for `C:\ProgramData`. The program refuses to start if it is.
- [ ] Test records were made only on a separate test computer or removed by a restore before real entry. Do not start the real records with leftover test data.

---

## 3. Business details, logo and terms

- [ ] **Settings**, **Business**: the real **Business name**, **Address**, **Phone number** and **Invoice terms and conditions** are typed in. No invoice can be issued until all four are filled (PC-11).
- [ ] The logo is added with **Choose logo file** (PNG or JPEG, up to 2 MB), if the client has one (PC-10). Without it the name stands alone.
- [ ] A test invoice is previewed, and the client has read the printed layout and the terms. The layout is a neutral A4 layout (PC-12).
- [ ] The text of the terms came from the client, not from TriVista Labs.

---

## 4. Staff names and the sign-in decision

- [ ] Every person who uses the program has a name in **Settings**, **Staff and sign-in**. Two people with the same first name get an initial.
- [ ] The owner understands that a name is a **label**. It shows on every record who did it. It is not proof of who it was (PC-15).
- [ ] **Decision on passwords:** switched on / left off. Written: ____________ (provisional: off).
- [ ] If switched on: each person has a password of at least 6 characters, the **recovery code** was written on paper and is kept **outside the office**, and the date is written on it (`ADMINISTRATOR_GUIDE.md`, section 3).
- [ ] The owner knows that anyone who can open Windows can still reach the records.

---

## 5. Items, prices, food menu and costs

The client supplies the lists. They are typed in at the office, using the steps in `docs/user/USER_GUIDE.md`, sections 5 and 6. There is no import of a list (Q2, PC-01).

- [ ] **Item categories** typed in (for example plates, buffet sets, wash basins, cups. The client's own groups).
- [ ] **Rental items** typed in, each with **Quantity owned now**, **Rental price per event** and **Replacement price** (PC-01 to PC-04).
  - **Warning.** Quantity owned is recorded as the opening stock. Count the real stock carefully, because every availability figure depends on it. Include items that are out with customers today, and see section 6 for how to record them.
  - An item with no **Replacement price** cannot be charged if it is lost or broken.
- [ ] The **Low-stock warning** number is set on each item that needs one, or left empty (PC-05).
- [ ] **Food menu**: categories and food items, in English and Sinhala, each with **Selling price per serving** (PC-06, PC-07).
- [ ] **Cost per serving** typed in where the client wants margins. An empty cost shows "not set" and is never counted as zero (PC-08).
- [ ] A person who reads Sinhala has checked the Sinhala names on screen, on a printed invoice and in an Excel file (M-05). **[Not yet verified]**
- [ ] The lists were checked by the client against their own records. Every price is the client's, not a guess.
- [ ] A backup is made after the lists are typed in (section 8).

---

## 6. Bookings and money that exist before go-live (PC-30)

**Confirmed method** (PC-30, answered by the project owner on 2026-12-09): enter open bookings as real bookings. Opening stock is a labelled movement, and every entry is audited. The program has no import and no special "opening" label for bookings and payments, so the method below uses the normal screens. **Do one invented example on a test copy first**, and check the totals, before doing it for real.

First, write down on paper, from the client's own records, **on the go-live day**:

1. Which bookings are open, with the customer, date, items and agreed prices.
2. Which equipment is out with which customer today, and how many.
3. Which customers have paid something already, how much, on what date and by what method.
4. Which customers still owe money.
5. The last invoice number that has been given to a customer on paper.

Then enter:

**6.1 Open bookings**

- [ ] Each open booking is entered as a normal booking (**Bookings**, **New booking**) with its real customer, event date and agreed prices (`USER_GUIDE.md`, section 4.1), and is confirmed. Confirming reserves the stock.
- [ ] Stock that is short for an old booking shows a shortage. Check the stock count first, rather than accepting a shortage with a reason.
- [ ] Past events that still owe money are entered as bookings too, so the balance is recorded. An event date in the past gives the warning "The event date has already passed." It is a warning and does not stop the booking (`src/main/domain/booking-draft.js`). **[Check with an invented example: that such a booking can be confirmed and sent out, and how the lists show it.]**

**6.2 Equipment already out**

- [ ] For equipment out with a customer today, use **Send out** on that booking and record the trip with the **real date** it left (`USER_GUIDE.md`, section 7). The quantity owned in section 5 already includes these units, so the store count falls and **Out with customers** rises. The program does not allow a trip dated in the future.
- [ ] Do not adjust stock by hand to show equipment as out.

**6.3 Money received before go-live**

- [ ] Each payment already received is entered with **Record payment**, using the **real date received** and the real method (`USER_GUIDE.md`, section 10.1). In **Notes**, type "Received before go-live" so the entry can be told apart later. The program has no label of its own for this, so the Notes are the only mark.
- [ ] After entering, the booking's balance equals what the paper record says the customer owes.
- [ ] The owner understands that these payments appear in the monthly income of the earlier months in which they were really received. **The reports for months before go-live will be incomplete**, because only these open bookings were entered. Reports from the go-live month on are the ones to rely on. The **Cash book** does not include cash that existed before the program.

**6.4 Invoices already given on paper**

- [ ] Paper invoices already given to customers are not re-entered as program invoices unless the client decides to. If a booking is to be billed in the program, issue it as normal.
- [ ] The next invoice number is set in section 7 so that no number repeats one with a customer.

---

## 7. Invoice starting number

- [ ] The last invoice number given to a customer (on paper or in a previous system) is: ____________
- [ ] **Settings**, **Invoices**: **Next invoice number** is checked. If it is lower than the last number given out plus one, press **Change**, type the **Prefix** (for example INV-) and the **Next invoice number**, and press **Save numbering**. The program refuses a number that was used or one lower than the last.
- [ ] The owner knows: **numbers only go up and are never used again**. A void invoice keeps its number.

---

## 8. Backups

Steps: `docs/user/BACKUP_AND_RESTORE.md`.

- [ ] The installer was built with `google-oauth.json`, and the registration at Google is **In production** (`GOOGLE_DRIVE_SETUP.md`). M-15 passed with a test Gmail.
- [ ] **Settings**, **Backup**: the owner's Gmail is connected (the owner signs in himself), and the file is seen on `drive.google.com` (PC-16).
- [ ] If a folder is wanted as well: a **Backup folder** is chosen (OneDrive or Google Drive folder, or a folder on a USB drive) (PC-16). If neither the Drive nor a folder is used, backups stay on this computer only, and the Dashboard shows a warning.
- [ ] **Back up now** shows "Backup made and checked." and the second folder shows the file. **[Not yet verified with a real USB drive or synced folder.]**
- [ ] If the second folder is OneDrive or Google Drive: the file is seen on the provider's web page from another device. The program cannot see this itself.
- [ ] A **USB copy** is made with **Copy to another folder or USB drive**, and the drive is kept away from the computer (and from the office, if possible).
- [ ] A **test restore** was done on invented records, with a second computer if there is one (`INSTALLATION_GUIDE.md`, section 7, and M-07, M-09). **[Not yet verified]**
- [ ] The retention numbers are accepted by the owner (PC-17): newest 10, then 14 daily, 8 weekly, 12 monthly.
- [ ] The owner knows backups are **not encrypted** and has chosen how to keep the second copy private (PC-26, KI-03).
- [ ] The owner knows to close the program with the normal close button at the end of the day, and that nothing is backed up while it is closed.
- [ ] The owner has the monthly checklist (`BACKUP_AND_RESTORE.md`, section 11).

---

## 9. Printer, notifications, date and time

- [ ] The office printer is set to **A4** as the Windows default printer (KI-04). The program cannot choose a printer: the Windows print window must be used each time. **[Check on the office computer]**
- [ ] A test invoice, a dispatch note and one report PDF were printed. Nothing is cut off and Sinhala names print correctly (M-03, M-04, M-05).
- [ ] **Windows notifications** are on in Windows (Windows **Settings**, **System**, **Notifications**), and in **Settings**, **Reminders** the notification is switched on. The time is as the client wants (now 08:00). A real notification appeared and its click opened the program (M-06). **[Not yet verified]**
- [ ] The computer's **date, time and time zone are correct**. The time zone is **(UTC+05:30) Sri Jayawardenepura** (Asia/Colombo). A wrong date makes every date in the program wrong and can make invoices and reports wrong. Set Windows to set the time automatically if the computer is online.
- [ ] The screen is readable at its real size and scaling. 125% and 150% have not been tried (M-10). **[Not yet verified]**

---

## 10. People

- [ ] Training is done (`ACCEPTANCE_CHECKLIST.md`, D-2). Names and dates: ____________
- [ ] Each person has `USER_GUIDE.md` and knows where `BACKUP_AND_RESTORE.md` is.
- [ ] The owner has `ADMINISTRATOR_GUIDE.md`, the recovery code (if passwords are on) and the TriVista Labs contact details.
- [ ] The acceptance checklist is signed (`docs/handover/ACCEPTANCE_CHECKLIST.md`).

---

## 11. The first real day

- [ ] Before the first booking: **Back up now**, and write the time.
- [ ] Take the first real booking with TriVista Labs present, or on a call.
- [ ] Look at the **Backup & restore** page at midday and at the end of the day: **Last good backup** has a recent time.
- [ ] At the end of the day, close the program with its normal close button and wait for it to finish.
- [ ] The next morning: open the program, check that the records are all there, and that the Dashboard shows what is due today.
- [ ] After one week: the monthly backup check in `BACKUP_AND_RESTORE.md`, section 11, is done once. Problems are written down and sent to TriVista Labs (`ADMINISTRATOR_GUIDE.md`, section 9).

---

## Sign-off

| | Name | Signature | Date |
|---|---|---|---|
| For Lakshitha Catering Service | | | |
| For TriVista Labs | | | |
