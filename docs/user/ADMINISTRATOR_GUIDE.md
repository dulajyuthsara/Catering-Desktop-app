# Administrator guide: Lakshitha Catering & Event Rental

For the business owner, and for TriVista Labs when they give support. It explains where the records are kept, how backups, staff names and sign-in work, and what to do when something goes wrong. Daily work is in `USER_GUIDE.md`. Backup steps are in `BACKUP_AND_RESTORE.md`. Installing is in `INSTALLATION_GUIDE.md`.

**Contact for help.** TriVista Labs. Email contact@trivistalabs.lk, phone 0781149001, 35 Edward Ln, Colombo 03, Sri Lanka.

**Status (9 December 2026).** Written from the program's code, its screens and its automated tests. The program has not yet been installed on the office computer. Points that need a check there are marked **[Check on the office computer]**. Points that depend on an answer from the client are marked with a `PC` number, from `docs/ai/PENDING_CONFIRMATIONS.md`. They are provisional until the client answers.

---

## 1. Where everything is kept

| What | Where |
|---|---|
| The program | A **Lakshitha Catering** folder under `C:\Program Files` **[Not yet verified]** |
| The records and everything the program makes | `C:\ProgramData\Lakshitha Catering` (ADR 0005, PC-25) |

`ProgramData` is hidden in Windows. To open the folder, use **Show in folder** on the **Backup & restore** page, or **Open the data folder** on the program's problem screen.

Inside the records folder:

| Name | What it is | Can I touch it? |
|---|---|---|
| `business.db` | All bookings, customers, stock, payments, invoices, expenses, settings and staff names | **No.** Never open, copy, move, rename or delete it. A copy made while the program is open can be broken. |
| `business.db-wal` and `business.db-shm` | Companion files of the live records. They hold the newest changes until the program tidies them up. They appear while the program is open | **No.** |
| `backups` | The backups the program makes | You may look. Do not rename or delete files. The program removes old backups itself (section 2). |
| `logs` | Technical log files for support (section 9) | You may copy them to send to TriVista Labs. |
| `temp` | Working files. Emptied at each start | No. |
| `installation.json` | A marker that this computer has had records. It helps the program tell "records are missing" from "first start" | No. |
| `instance.lock.db` | A lock file that stops two Windows accounts opening the records at once | No. |
| `Old records set aside ...` | Appears only if someone chose **Start with empty records** (section 5). The old files are kept in it | Keep it. TriVista Labs can look at it. |

The program also keeps a small file with the window position and its browser cache in a separate Windows folder for the program. That is not business data and is not in the backup.

**The records are on this computer only.** The program never uploads them. It works fully without the internet. A second copy exists only if you set a backup folder (section 2).

**Not in a backup:** Excel files and PDFs you saved, and paper copies. Keep your own copies.

---

## 2. Backups: settings and the second copy

Full steps are in `BACKUP_AND_RESTORE.md`. This section is the owner's summary.

- While the program is open it makes backups by itself, when something has changed since the last one. It checks every half minute. It makes none while the program is closed or the computer is off, and none on a day with no new entries.
- You can press **Back up now** at any time, on the **Backup & restore** page.
- The program makes a safety copy before every upgrade (**Before upgrade**) and before every restore (**Before restore**).
- Every backup is read back and checked after it is made. The page says **Checked**.

### Settings (Settings, then Backup)

| Setting | What it does | Value now (provisional, PC-17) |
|---|---|---|
| **Backup folder** | A second folder that backups are copied into. See below | Not set at first. Backups are then on this computer only |
| **Daily backup at** | The time of the daily backup | 17:00 |
| **Wait after a change** | A backup is made this long after the last change | 2 minutes |
| **But never wait longer than** | The longest wait while changes keep coming | 15 minutes |
| **Keep the newest** | How many of the most recent backups are kept | 10 |
| **Keep one a day for** | Then one a day for this many days | 14 days |
| **Keep one a week for** | Then one a week | 8 weeks |
| **Keep one a month for** | Then one a month | 12 months |

Press **Save changes** after a change. Do not lower the keep settings without a reason. The newest good backup is never removed. Safety copies are kept at least 30 days. Files you put in the backup folder yourself are left alone.

### The second copy: a synced folder or a USB drive

A backup on the same computer is lost if the computer is stolen or breaks. Choose one second place.

- **Google Drive with the owner's Gmail address (recommended).** In **Settings**, **Backup**, type the address and press **Connect Google Drive**. The owner signs in at Google and allows the access. Every new backup is then saved there, and Google confirms each file. Steps: `BACKUP_AND_RESTORE.md`, section 4.0. **[Check on the office computer]** with the real account.

- **A OneDrive or Google Drive folder.** In **Settings**, **Backup**, press **Choose folder** and pick a folder inside your OneDrive or Google Drive folder. The program puts a checked copy there. **The OneDrive or Google Drive program, not this program, sends it to the internet.** This program cannot see whether that finished. It says "copied to the folder", never "uploaded". Look at the OneDrive or Google Drive page on another device now and then. **[Check on the office computer]** with a real account.
- **A USB drive.** Choose a folder on the drive in the same way, or use **Copy to another folder or USB drive** on the backup page for a one-off copy. **[Check on the office computer]** with a real USB drive.
- The live records are never put in this folder. If the folder is missing (a drive unplugged, or no internet), the backup on the computer is still made, and the program tries the copy again.

### Warnings

A warning shows on the Dashboard under **Needs attention** and as a mark beside **Backup & restore**. A red warning is also sent as a Windows notification while the program is open **[Check on the office computer]**. The common ones: no backup yet, no backup folder chosen ("Backups are only on this computer..."), new records but no backup in 24 hours, and a failed backup. What to do for each is in `BACKUP_AND_RESTORE.md`, section 5.

### Backups are not encrypted

Anyone who can open the backup folder, the second folder or the USB drive can read the backups. They hold customer names, phone numbers, addresses and all the money records. A second copy in OneDrive or Google Drive is only as private as that account. Use a strong password and two-step sign-in on that account, and keep USB drives locked away. Whether backups should be locked with a password is still open with the client (PC-26, known issue KI-03). A lost password would make a locked backup useless, so no password has been added.

### Monthly check

The owner's monthly checklist is in `BACKUP_AND_RESTORE.md`, section 11.

---

## 3. Staff names and password sign-in

(PC-15 is open: the client has not said whether staff need separate sign-ins. ADR 0008.)

- **Names.** Staff pick their name when the program opens. If there is only one name, it opens straight away. A name is a **label**. It is saved on every record to show who did it. It is **not proof of who someone is**. Anyone may use any name.
- **Roles.** There are none. Every person may do everything, including accepting a shortage with a reason (PC-19).
- **Adding, renaming or stopping a name:** **Settings**, **Staff and sign-in**. A name is never deleted, so the history stays complete. **Stop using** removes it from the list of choices. Records made under it keep it.
- **Passwords are off until someone switches them on.** They then say who is working, and the program refuses business actions until someone signs in. A password needs at least 6 characters. After several wrong tries the program makes the person wait 60 seconds. Passwords are stored in scrambled form (scrypt with a salt for each person), not as text.
- **A password does not protect the files.** Anyone who can sign in to Windows and open the records folder can copy `business.db`. See section 8.

### The recovery code

1. When passwords are switched on (**Settings**, **Staff and sign-in**, **Ask for a password when the app opens**), the program shows **Write down the recovery code** **once**.
2. Write it on paper. Keep it **outside the office**. The window cannot be closed until you tick **I have written the recovery code down and will keep it outside the office**.
3. Only a scrambled form of the code is stored. TriVista Labs cannot read it back for you.
4. If everyone forgets their passwords, on the sign-in screen press **Forgot the password?**, type the **Recovery code** and a **New password**, then press **Set new password**.
5. The code is created again each time passwords are switched on. Switching passwords off and on again gives a new code, and the old one stops working.
6. A restore brings back the passwords **and the recovery code** that were in use on the day of the backup (`BACKUP_AND_RESTORE.md` says the same, and lists the recovery code coming back after a restore as not yet confirmed on a real computer). Keep every recovery code you wrote down, with the date.

If the recovery code is lost and everyone forgets their passwords, the owner cannot get in through the program. Contact TriVista Labs. **[There is no documented support procedure for this yet. The project owner should decide one.]**

---

## 4. Invoice numbers

- Invoice numbers are given in order, such as `INV-0001`, `INV-0002`, when an invoice is **issued**. A preview has no number.
- **Numbers only go up and are never used again.** A void invoice keeps its number. A failed issue leaves no gap in the tests.
- To see or change the next number, open **Settings**, **Invoices**. **Next invoice number** shows it. Press **Change** to set the **Prefix** and **Next invoice number**, then press **Save numbering**. The program refuses a number that has been used, and refuses to go down.
- **After a restore, check the numbers.** If invoices were given to customers after the backup was made, set the next number higher than the last one given out. The program also tries to avoid reuse itself, but check the number against your paper copies.
- An issued invoice can never be edited. A mistake is handled with **Void**, **Revise** or a supplementary invoice (`USER_GUIDE.md`, section 11).

---

## 5. Business details, logo and invoice terms

Open **Settings**, **Business**.

- **No invoice can be issued until the Business name, Address, Phone number and Invoice terms and conditions are all filled in** (PC-11). Until then the invoice preview says "Cannot issue yet."
- The **logo** is optional (a PNG or JPEG, up to 2 MB). Without it the business name is printed alone (PC-10). The logo is stored in the records and goes into the backups.
- An invoice that was already issued keeps the logo and details it had. Changing them later does not change old invoices.
- The invoice layout is a neutral A4 layout designed by TriVista Labs. It was not copied from the client's own bill, because no sample was received (PC-12).
- The terms and conditions text must come from the client. TriVista Labs does not write the client's terms.

---

## 6. Reminders and Windows notifications

Open **Settings**, **Reminders**.

| Setting | What it does | Value now (PC-13, PC-21) |
|---|---|---|
| **Remind me before equipment is due back** | Days before the return date when the program starts to warn | 1 day. Equipment due today and overdue is always shown |
| **Show reminders at** | Time of day of the Windows notification | 08:00 |
| **Show a Windows notification** | On or off | Set during first setup |
| **Return or pay by, for missing equipment** | Days a customer is given after a last collection with missing units | 1 day |

- The Dashboard always shows what is due and overdue, with phone numbers.
- A Windows notification appears **only while the program is open**. If the computer was off at 08:00, the missed reminders show on the Dashboard when the program starts.
- Windows notifications must also be on in Windows itself (Windows **Settings**, **System**, **Notifications**). **[Check on the office computer]**: this has only been tested with a stand-in for Windows.
- The notification does not contain phone numbers. The reminders are only on this computer. The boss sees them only by using it (PC-13).

---

## 7. The activity log

Open **Activity log** in the left menu. It lists who did what, when and why, and it cannot be changed. It starts with the last 7 days. Tick **Overrides and corrections only** to find shortage overrides, reversals, corrections and price reductions with their reasons.

- Use it to answer "who recorded this?" and "why was this reversed?"
- It shows the name that was chosen at the time. Without passwords, that is only a label (section 3).
- It is part of the backup.

---

## 8. Keeping the records private

The program does not protect the computer. Protect the computer:

1. Every Windows account has a **password**. Do not leave an account without one.
2. Lock the screen when leaving the computer (**Windows key + L**), and set Windows to lock after a few minutes.
3. Turn on **device encryption** or BitLocker in Windows, if the computer offers it, so that a stolen computer cannot be read. Keep the Windows recovery key outside the office. **[Check on the office computer]**: whether this Windows edition offers it.
4. Anyone who can sign in to this computer can copy the records and the backups. Give Windows accounts only to people who may see customer details.
5. Backups are **not encrypted** (section 2, PC-26, KI-03).
6. Keep USB backup drives locked away.
7. Do not send backups or customer details by email.

---

## 9. What to send TriVista Labs when something goes wrong

1. **Write down the exact message.** Take a photo of the screen with your phone if you can. Many messages carry a **reference number** (six letters and numbers). Give it.
2. **Write down what you were doing**, the time, and who was working.
3. **Do not retry again and again.** Do not reinstall. Do not delete anything. A reinstall is almost never the answer, because the records stay on the computer.
4. **Send the log files if asked.** They are in `C:\ProgramData\Lakshitha Catering\logs`: `program.log` and, if present, `program.1.log` to `program.4.log`. Each is at most 1 MB. Ask TriVista Labs how to send them.
   - The logs hold technical codes, record numbers and error locations. The program is built to keep out names, phone numbers, addresses, notes and passwords, and to remove long digit strings and quoted text from the messages. **This has been tested, but read a file before you send it if you are unsure.**
5. **Do not email customer data**, `business.db` or backups, unless TriVista Labs has agreed a safe way with you. If TriVista Labs needs the records to find a fault, agree first how they are sent and who may see them. **[The client and TriVista Labs have not yet agreed how. Left for the project owner.]**
6. If it is about a backup: say the date and time of the **Last good backup** shown on the **Backup & restore** page.

---

## 10. Messages about the records folder

These appear when the program cannot open its records. **Nothing is deleted or changed** by any of them. The program never creates a new empty folder in another place.

On the problem screen the title is **The business data could not be opened**, and the words above are shown under it. **Restore from a backup** is not offered for these problems, because a restore needs a usable folder: fix the folder first. **Show details** adds the problem code for TriVista Labs.

| Message | What it means | What to do |
|---|---|---|
| "The program could not find out where the records are kept. Nothing was changed. Restart the computer, and contact TriVista Labs if this message comes back." | Windows did not tell the program where `ProgramData` is | Restart the computer. If it comes back, contact TriVista Labs. |
| "The records must be kept on this computer, not on a network drive. Nothing was changed. Contact TriVista Labs." | The records folder is on a network location | Do not move anything. Contact TriVista Labs. |
| "The records are in a folder that OneDrive, Google Drive or a similar program copies to the internet. That can damage them, so they were not opened. Nothing was changed. Contact TriVista Labs to move the folder." | The records folder is inside a synced folder, or a folder that looks like one | Do not move anything yourself. Contact TriVista Labs. Do **not** turn off OneDrive and open the program again. |
| "This Windows account is not allowed to use the folder that holds the records, or the disk is full. Nothing was changed. Sign in with the account you normally use, or contact TriVista Labs." | The Windows account has no permission to write in `C:\ProgramData\Lakshitha Catering`, or there is no free disk space | Free disk space. Sign in with the account used at installation. If it persists, contact TriVista Labs. The installer gives the **Users** group permission, so a missing permission suggests the install did not finish (M-11, not yet verified). |
| "The program is already open in another Windows account on this computer. Ask that person to close it, then try again. Your records are safe." | Another Windows account has the program open. The screen is titled **The program is already open** | Ask them to close the program, then press **Try again**. A crash or power cut does not leave the program locked. |
| "The file that holds the records is missing. The program did not create an empty one in its place. Restore a backup, or contact TriVista Labs." | `business.db` is gone | Press **Restore from a backup** (`BACKUP_AND_RESTORE.md`, section 10). |
| "The file that holds the records did not pass its safety check, so it was not opened. Nothing was changed. Restore a backup, or contact TriVista Labs." | The records file is damaged | Same: press **Try again** once, then **Restore from a backup**. |
| "The file that holds the records could not be opened. Another program may be using it, or the disk may be full. Nothing was changed. Wait a minute and try again." | A virus checker or another program holds the file, or the disk is full | Wait a minute, free disk space, press **Try again**. |
| "This data was saved by a newer version of the program. Install the newer version to open it. Nothing was changed." | An older version of the program was installed over newer records | Install the newer version. Do not restore. |
| "This new version must prepare the records first, and that needs a backup. The backup could not be made, so nothing was changed. Free some disk space and try again." | An upgrade stopped because the safety copy failed | Free disk space and open the program again. |
| "The records could not be prepared for this version. They are unchanged, and a backup was made. Install the previous version again, or contact TriVista Labs." | An upgrade could not finish | Contact TriVista Labs. Install the previous version if told to. The backup named **Before upgrade** is in the list. |
| "The program could not open the records. They were not changed. Give TriVista Labs the reference (six characters)." | An unexpected fault | Write down the reference and contact TriVista Labs. |
| "Something went wrong and the program has to close. Everything you saved is safe. Open the program again. If this comes back, give TriVista Labs the reference (six characters)." | An unexpected fault in the running program | Open the program again. If it comes back, give the reference. |
| "The screens of the program could not be opened. Your records are safe. Install the program again, or contact TriVista Labs." | The program's own screens failed to load | Contact TriVista Labs. Reinstalling the program does not touch the records. |
| "The program is not answering" with **Wait** and **Close the program** | The window stopped responding | Choose **Wait** first. If it stays stuck, choose **Close the program**. Saved records are safe. Anything typed and not saved is lost. |

If the program is **opened with an unusual switch** such as `--remote-debugging-port`, the installed program closes at once. This is on purpose. Remove the switch from the shortcut.

---

## 11. Choices that depend on the client

The program works today with a safe choice for each. The owner should read these and answer them. The questions in plain words are in `docs/CLIENT_CONFIRMATIONS.md`.

| Topic | Choice now | PC |
|---|---|---|
| Windows accounts | One office computer and one Windows account shared by the staff (answered by the project owner on 2026-12-09). The records folder is the same for every account, and only one person can have the program open at a time | PC-25 |
| Backup provider and retention | Any folder. Retention as in section 2 | PC-16, PC-17 |
| Backup encryption | None | PC-26 |
| Separate sign-ins | Names only. Passwords can be switched on | PC-15 |
| Who may accept a shortage | Any staff name, with a reason | PC-19 |
| Discounts | Answered by the client on 2026-12-10 and 2026-12-11. Given on a booking's last step, as an amount or a percentage, with a reason; no setting needed. Fixed at confirmation. There is no **Reduce the price** and a refund never lowers the price. **Reduce charge** on a replacement or cancellation charge stays | PC-27 |
| Same-day reuse of equipment | Answered by the client on 2026-12-11: equipment that comes back on a day can go out again that day | PC-20 |
| Quotations | Answered by the client on 2026-12-11: a draft or confirmed booking can print or save a quotation (**More**, **Quotation (print or PDF)**). It is not an invoice and is not sent by the program | PC-29 |
| Equipment sets on the invoice | Answered by the client on 2026-12-11: the invoice shows only the set name, the number of sets, the price and the amount | PC-32 |
| Reminders | Section 6 | PC-13 |
| Cancellation charges | Typed by hand, never added by the program. Possible once equipment was sent out (even if it all came back, and for equipment-only bookings) or once food preparation has started. Before both, nothing is owed (Q21). Answered by the project owner on 2026-12-09 | PC-14, PC-31 |
| Missing equipment deadline | 1 day after the last collection | PC-21 |
| Damaged equipment | Full replacement price after staff confirm it | PC-22 |
| Bill timing and extra charges | Staff choose when to issue. Later charges on an extra invoice | PC-24 |
| Printer | The program cannot choose a printer. The office printer must be set to A4 in Windows | KI-04 |

Other limits of this first version are in `docs/handover/HANDOVER_REPORT.md`.
