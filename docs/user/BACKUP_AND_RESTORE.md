# Backup and restore guide

For the owner and office staff. The general guide is `USER_GUIDE.md`.

**Status (9 December 2026).** Written from the program's screens and from the automated tests, which used a test copy of the program. A restore was tested there. It has **not** been tried on the office computer, with a real USB drive, or with a real OneDrive or Google Drive folder. Those points are marked **[Check on the office computer]**.

**Contact for help.** TriVista Labs. Email contact@trivistalabs.lk, phone 0781149001, 35 Edward Ln, Colombo 03, Sri Lanka.

---

## 1. The short version

- The program keeps its records on this computer only. Backups are copies of those records.
- Backups are made without you pressing anything, while the program is open. You can also press **Back up now** at any time.
- A second copy in a OneDrive or Google Drive folder, or on a USB drive, protects you if this computer is stolen or breaks. **Choose one.**
- Backups are **not encrypted**. Anyone who can open the backup folder, the second folder, or the USB drive can read them, including customer names and phone numbers. The second copy is only as private as the OneDrive or Google account it goes to. Keep USB drives locked away.
- Restoring **replaces everything** with the state of the backup. Read section 7 before you do it.
- The program makes a safety copy before every restore, so a restore can be undone.

---

## 2. What is backed up, and when

### 2.1 What is in a backup

Everything in the program's records: customers, bookings, equipment and stock, food menu, payments, invoices, expenses, the activity log, settings, staff names, **staff passwords and the sign-in setting**, and the logo.

**Not in a backup:** Excel files and PDFs you saved. Keep your own copies of those. Paper invoices and receipts are not in it either.

### 2.2 When a backup is made

While the program is open, it checks every half minute whether a backup is due. It makes one only when something has been entered since the last backup. If nothing changed, it makes none, so a quiet day has no new backup.

| When | What happens |
|---|---|
| After changes | About 2 minutes after the last change. If entries keep coming, it still backs up at least every 15 minutes. |
| Daily | At the daily time (17:00 for now), if there are changes not yet backed up. |
| When the program starts | If changes are waiting from last time, and the last good backup is over a day old or the daily time has passed. |
| When the program closes | A last backup is made first, if changes are waiting. The window waits for it. Do not switch the computer off while it is closing. |
| Back up now | Whenever you press the button. |
| Before upgrade, before restore | Safety copies made by the program. |

The program can only back up while it is open. If the computer is off or the program is closed, nothing is backed up. Close the program with the normal close button at the end of the day.

---

## 3. The backup page

Open **Backup & restore** in the left menu. At the top you read, for example:

"Last good backup: 9 Dec 2026, 14:05 (3 hours ago). It was saved on this computer and checked."

**Buttons**

- **Back up now**: makes a backup and checks it.
- **Copy to another folder or USB drive**: makes a fresh backup and also puts it in a folder you choose, once.
- **Restore from a backup**: see section 7.

**The list of backups**

| Column | Meaning |
|---|---|
| Date and time | When it was made. |
| Kind | **Manual**, **After changes**, **Daily**, **When the program started**, **When the program closed**, **Before upgrade**, **Before restore**. |
| Size | How big the file is. |
| Checked | **Checked** means the program read it back after making it. **No record of a check** means the program has no record of one, for example for a file that came from elsewhere. It is not an error. Press **Check this backup** to check it now. |
| Copied to the backup folder | **Copied at (time)**, **Not copied: (reason)**, **No folder chosen**, or **Not recorded**. |

On each row, **Actions** has:

- **Check this backup**: reads the file again. You see "Backup of (time) is readable and passed its check." or "This backup failed its check."
- **Restore this backup**.
- **Show in folder**: opens this computer's backups folder in Windows.

If the list is empty it says "No backups yet. Press Back up now to make the first one."

### 3.1 Make a backup now

1. Open **Backup & restore**.
2. Press **Back up now**.
   - You see a green message "Backup made and checked." and a short list of the places: **This computer**, **Backup folder**, **The folder you chose**, each with "Saved on this computer and checked." or "Copied to the backup folder and checked."
   - Yellow message "Backup made, but not copied everywhere.": the backup on this computer is good. The second copy failed. Read the line next to **Backup folder** and see section 4.4.
   - Red message "The backup was not made.": see section 9. Your records are safe on this computer.

Do this before you restore, before a computer upgrade, and before a long break.

### 3.2 Where the files are

The records and backups are in the folder `C:\ProgramData\Lakshitha Catering` . <!-- PC-25, ADR 0005 -->

- `business.db` is the live records. **Never copy, move, rename or delete this file yourself**, and never open it with another program. A file copied while the program is open can be broken.
- `backups` holds the backups.
- Windows hides the `ProgramData` folder. To open the backups folder, use **Show in folder** on the backup page instead of looking for it.

The program refuses to start if the records are in a OneDrive, Google Drive or network folder.

A backup file is named like `lakshitha-backup-20261209-170000-daily.zip`: the date, the time and the kind.

---

## 4. The second copy: OneDrive, Google Drive or a USB drive

A backup on the same computer is lost if the computer is stolen, breaks, or catches fire. A second copy somewhere else protects you.

### 4.0 Google Drive with your Gmail address

This is the easiest second copy. You need the internet and your Google account.

1. Open **Settings**, then **Backup**.
2. Type your Gmail address in **Gmail address** and press **Connect Google Drive**.
3. Google opens in your browser. Sign in with the same address and allow the access. You type the password only at Google, never in this program.
4. Go back to the program. It says "Connected" with your address, makes a backup, and says "Saved in the Google Drive of ... and checked."

From then on every new backup is saved there too, in the folder **Lakshitha Catering backups**. "Checked" means that Google confirmed it has the whole file.

- Without internet, the backup on this computer is still made. The program tries the Drive again about every 15 minutes while it is open. After a whole day without a copy in the Drive you see a warning.
- If it says "Google Drive is no longer connected", press **Disconnect** and connect again. This happens, for example, after the permission was removed at Google.
- If the Drive is full, free some space in Google Drive, Gmail or Google Photos.
- The program can only use its own backup files. It cannot see your other files.
- Old backups go to the bin of the Drive by the same keep settings as on this computer.
- **Disconnect** stops new copies. Backups already in the Drive stay.

**[Check on the office computer]** with the real account. If Settings says "not prepared for Google Drive", contact TriVista Labs.

### 4.1 A folder: what the program does and does not do

- The program makes a finished, checked backup on this computer first. Only then does it copy that file to the second folder, and compares the copy with the original.
- It never puts the live records in that folder.
- If the second folder is not available (a USB drive that is unplugged, or no internet), the backup on this computer is still made. The program tries the copy again every 15 minutes or so while it is open.
- **The program cannot see what a OneDrive or Google Drive app does with this folder** (a Drive connected as in 4.0 is different). It only puts files in the folder. If your OneDrive or Google Drive program watches that folder, that program sends the files to the internet when it is connected. The program cannot see whether that has finished. The backup page says: "If your OneDrive or Google Drive app watches that folder, it copies the files to the internet when it is connected. This program cannot see whether that has finished."
- To be sure the second copy arrived, look at the OneDrive or Google Drive page on another device now and then (see the checklist, section 11).

### 4.2 Choose or change the second folder

1. Open **Settings**, then **Backup**.
2. Find **Backup folder**. It says "Not set". Press **Choose folder** (or **Change folder**).
3. In the Windows window, choose the folder.
   - For OneDrive or Google Drive: choose a folder inside your OneDrive or Google Drive folder. Make a new folder named "Lakshitha backups" first, so the files are in one place.
   - For a USB drive: choose a folder on the USB drive. **[Check on the office computer]** with the real USB drive.
4. You see "This folder can be used. Backups will be copied into it." then "Backup folder saved."
   - If not, the program says why: "This folder cannot be found. Connect the drive, or choose another folder." / "This folder already belongs to the program. Choose another folder, so there is a second copy." / "This folder contains the records of the program, so it cannot be used for copies. Choose another folder." / "The program is not allowed to write in this folder, or the drive is full. Choose another folder."
5. Press **Open Backup & restore to back up now**, then **Back up now**, to test the folder.
   - You see **Backup folder** in the list with "Copied to the backup folder and checked."

There is no separate setting for USB drives and no switch to turn off backups after changes.

### 4.3 Stop copying

1. **Settings**, **Backup**, **Stop copying**.
2. Press the button in the window "Stop copying backups to this folder?" It says "Backups stay on this computer only. Copies already in the folder are not removed."

### 4.4 When the copy fails

The page shows a yellow line, for example "(reason) The backup on this computer is safe. The program tries again by itself."

- Drive not found: plug the drive in, or check that the folder still exists.
- Not allowed to write, or the drive is full: free some space, or choose another folder.
- "The copy in (folder) did not match the backup, so it was removed. The drive may be failing.": try another drive or folder.

### 4.5 A one-off copy for a USB drive

1. Plug in the USB drive.
2. Press **Copy to another folder or USB drive** on the backup page.
3. Choose the folder in the Windows window.
   - You see "The folder you chose" in the result list with "Copied to the folder you chose and checked."
   - Closing the window without choosing changes nothing.
4. Unplug the drive only after the message appears. **[Check on the office computer]**: use "Safely remove" in Windows first.

---

## 5. Reading the warnings

### 5.1 The left menu

The line at the bottom shows "Backed up (day and time), checked", or "No backup yet", with "Needs attention" when something is wrong. It does not show how old the backup is. Open the backup page for that.

### 5.2 Warnings

A warning shows in **Needs attention** on the Dashboard and as a mark beside **Backup & restore**. A red warning also appears as a Windows notification. **[Check on the office computer]**

| Message | What to do |
|---|---|
| "There is no backup yet. Press "Back up now" to make the first one." | Press **Back up now**. |
| "The last backup file was moved or deleted from this computer. Press "Back up now" to make a new one." | Press **Back up now**. Find out who moved it. |
| "There are new records, but no backup in the last 24 hours. The last good backup is from ..." | Press **Back up now**. If it fails, see section 9. |
| The last backup failed | Read the reason on the page and see section 9. |
| "Backups are only on this computer. If it is stolen or breaks, they are lost with it. Choose a backup folder in Settings." | Choose a second folder (section 4.2). This warning stays until you do. |
| "(reason) The backup on this computer is safe. The program tries again by itself." | Section 4.4. |

---

## 6. How long backups are kept

To stop the disk filling up, old backups are removed by the program. For now it keeps: <!-- PC-17 -->

- the newest 10 backups,
- one backup a day for the last 14 days,
- one a week for the last 8 weeks,
- one a month for the last 12 months.

Safety copies (**Before restore** and **Before upgrade**) are kept for at least 30 days. The newest backup is never removed. The program removes only files that it recognises as its own backups, and only after a new backup in the same folder worked. A file you put in the folder yourself is left alone, and the one-off copies from **Copy to another folder or USB drive** are never removed.

The same rules apply to the second folder. The owner can change these numbers in **Settings**, **Backup**: **Daily backup at**, **Wait after a change**, **But never wait longer than**, **Keep the newest**, **Keep one a day for**, **Keep one a week for**, **Keep one a month for**. Press **Save changes**. You see "Settings saved." Do not lower them without a reason.

---

## 7. Restore on this computer

**Warning. Read this first.**

- A restore **replaces ALL** current bookings, payments, stock, expenses and settings with the records in the backup.
- Anything entered after the backup was made is **lost from the program**. Invoice and booking numbers that were already given out are not reused.
- **Staff names and passwords go back to that date too.** Sign in with the password that was in use then.
- Check your paper invoices and receipts first, so you can enter what is missing afterwards.
- If the program only needs closing and opening again, you do not need a restore.
- Do not switch the computer off while it says "Do not close the app".

Make sure nobody else is entering anything. Then:

1. Open **Backup & restore** and press **Restore from a backup**. (To restore a specific row, use **Actions**, **Restore this backup** on it.)
2. **Choose**: pick the backup under **Backups on this computer**, or choose **Choose a backup file...** to pick a file from a USB drive or a downloaded file. Press **Next**.
3. **Check**: wait for the check. You see "This backup passed its check and can be restored." with the date it was made, its kind, size, and version.
   - A table **In this backup** and **Now** shows the numbers of **Customers**, **Bookings** (including drafts and cancelled), **Invoices**, **Money received** (less refunds), **Expenses** and **Equipment owned**. Compare them. If the backup shows far fewer bookings than **Now**, you have picked an old one.
   - If you see "This backup cannot be used." there is no **Next** button. Choose another backup.
   - "Some totals in this backup do not agree with each other. It can still be restored." is only a note.
   - Press **Next**.
4. **Confirm**: read the red warning "This replaces everything...". A blue note says "A safety copy of the records now here is made first, so this can be undone. It appears in the list as Before restore."
5. Type **RESTORE** in capital letters in **Type RESTORE to continue**. The button **Restore this backup** is available only then. Press it.
6. **Restore**: you see "Restoring... Do not close the app."
   - You see "Restored." with the safety copy sentence. Press **Open Dashboard**.
7. The program reloads. If passwords are on, or there are several names, you see **Who is working?** or the sign-in screen. Use the password that was in use on the day of the backup.
8. Check the Dashboard, the latest booking, and the latest invoice number.

**If it fails.** The program makes the safety copy first. If that copy fails, the restore does not start and nothing changes. If a check fails after the swap, the program puts the previous records back and says "Your previous records are in use. They were checked, and nothing was lost." If even that fails: "The previous records could not be put back automatically. They are still on this computer. Do not enter anything new, and contact TriVista Labs."

**To undo a restore.** The safety copy **Before restore** is in the list. Restore that one the same way. Anything entered since the first restore is lost again, so do it at once.

---

## 8. Restore on a new computer

Use this when the old computer is lost, broken or replaced.

1. Install the program on the new computer. TriVista Labs usually does this step, following `INSTALLATION_GUIDE.md`.
   - If the backups are in Google Drive as in section 4.0: open `https://drive.google.com`, sign in, open the folder **Lakshitha Catering backups** and download the newest file. Then go to step 3. Afterwards connect Google Drive again in Settings.
2. Get the newest backup file onto the new computer: from the OneDrive or Google Drive folder (install and sign in to that program first), or from the USB drive. If the file is in OneDrive or Google Drive, connect to the internet and wait until the file is fully downloaded.
3. Open the program. On the first screen, press **Use a backup from another computer**.
4. Press **Choose a backup file...** and choose the file.
   - You see "This backup passed its check".
   - If you see "This backup file could not be read. If it is on a USB drive, connect the drive again. If it is in a OneDrive or Google Drive folder, connect to the internet so that the file can be fetched. Nothing was changed.": follow it.
   - "This backup was made by a newer version of the program. Install the newer version first." means the program here is older.
5. Type **RESTORE** and press **Restore this backup**. The setup is skipped, because everything, staff names and passwords too, is in the backup.
6. Sign in with the password in use on the day of the backup.
7. Open **Settings**, **Backup**, and choose the backup folder of this computer. The restore never copies the old computer's folder setting, because that folder may not exist here.
8. Press **Back up now** and check for the green message.
9. If invoices were issued after the backup was made, raise the invoice number so it does not repeat one that is with a customer: **Settings**, **Invoices**, **Change**, type the next number, **Save numbering**. Numbers can only go up.

The recovery code for passwords goes back to the one that was in use when the backup was made. Keep every recovery code you wrote down, with the date.

---

## 9. When a backup fails

Your records are safe on this computer when a backup fails. The messages are:

| Message | What to do |
|---|---|
| "There is not enough free space on this computer to make a backup. Free some space and try again." | Free disk space, for example empty the Recycle Bin or move old files. Try again. |
| "The backup did not pass its safety check, so it was not kept. Older backups were not touched. Contact TriVista Labs today." | Contact TriVista Labs the same day. Do not restore. |
| "The backup could not be made. Try again, and contact TriVista Labs if this message comes back." | Try again once. Then contact TriVista Labs. |
| "(Folder) cannot be found, so the backup was not copied there. Connect the drive, or choose the folder again." | Section 4.4. |
| "This backup file is damaged and cannot be used." | Choose another backup. |
| "This is not a backup made by this program." | You chose the wrong file. |

---

## 10. When the program says the data could not be opened

If the program opens with **The business data could not be opened**, your records are not deleted. "Nothing has been deleted or replaced. Your bookings, payments and stock are still in the data file. Please do not reinstall the app."

The screen says what was found: "the data file is missing", "the data file did not pass its safety check", or "the data file was made by a newer version of the app".

1. Press **Try again** once. Sometimes it was a short problem.
2. If it still fails, press **Restore from a backup**. Choose a backup, check that it passed, type **RESTORE**, and press **Restore this backup**. You see "Restored. The program is opening with the restored records." Press **Continue**.
3. If you do not know what to do, press **Show details** and **Open the data folder** to see the folder, press **Close the app**, and contact TriVista Labs. Do not delete anything in it.

If the screen says **The program is already open**, another window or another Windows user is using the records. Close that, then press **Try again**.

### Start with empty records (last choice)

**Warning.** Use this only if there is no backup at all, and TriVista Labs has not been able to help. You will begin again with no bookings, payments or stock. This button appears only when the data is missing or damaged.

1. Press **Start with empty records...**.
2. Read "Use this only if you have no backup...". The old data files are kept, moved aside into a folder named like "Old records set aside ...", not deleted. TriVista Labs can still look at them.
3. Type **START EMPTY** and press **Start with empty records**. (**Not yet** goes back.)
4. The setup runs again (section 1.1 of the user guide). Invoice numbers continue from the highest number the program knows about.

---

## 11. Monthly checklist for the owner

Do this on the first working day of each month, and write the date in a notebook.

1. Open **Backup & restore**. Does it say "Last good backup" with a date from the last working day?
2. Is there a red or yellow warning on the Dashboard or the menu? If yes, section 5.
3. In the list, is **Checked** shown for recent backups, with **Copied at ...** in the last column?
4. Open the second folder (OneDrive or Google Drive in a browser on another device, or the USB drive). Is the newest file `lakshitha-backup-...zip` there, with today's or yesterday's date? **[Check on the office computer]**
5. Press **Check this backup** on the newest row. You see "passed its check".
6. Keep a USB drive away from the office if you use one, and swap it with a second one every week or month.
7. Free disk space on this computer: at least a few gigabytes. **[Check on the office computer]** how large the backups become with real data.
8. Every few months, ask TriVista Labs to help you try a restore on another computer, to be sure you know how to do it before you need it.
9. Keep the passwords' recovery code outside the office. Keep your own copies of important Excel files and PDFs.

---

## 12. What this guide could not confirm

- Copying to a real USB drive, and removing it.
- A real OneDrive or Google Drive folder, and whether the files arrive online.
- Windows notifications for red warnings.
- Restoring on a different computer from the packaged installer, and the recovery code coming back after a restore.
- How big backups get with real records, and how long a backup or restore takes.
- Installing the program with the installer on a clean computer (`INSTALLATION_GUIDE.md`).
- The contact details for TriVista Labs.
