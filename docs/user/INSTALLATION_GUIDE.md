# Installation guide: Lakshitha Catering & Event Rental

For the TriVista Labs person who installs the program at the client's office. Staff do not need this guide. Their guide is `USER_GUIDE.md`. Backups have their own guide: `BACKUP_AND_RESTORE.md`. What the owner and support need to know afterwards is in `ADMINISTRATOR_GUIDE.md`.

**Contact for help.** TriVista Labs. Email contact@trivistalabs.lk, phone 0781149001, 35 Edward Ln, Colombo 03, Sri Lanka.

## Status of this guide (9 December 2026)

Read this box first. It says what has and has not been seen working.

| | |
|---|---|
| **Verified** | The installer `Lakshitha-Catering-Setup-1.0.0.exe` (about 125 MB, **not signed**) was built with no installer error. The unpacked build was started on the development computer, and it refuses a debugging port, has its protections set, and opens no network connection (`docs/PROJECT_STATUS.md`, R-1 to R-3). The first-start, recovery and restore screens work in automated tests that use a test copy of the program. |
| **Not yet verified** | The installer has **not been run on any computer**. Not on a clean Windows 11 computer, not on the office computer. The shortcuts, the SmartScreen warning, upgrade, uninstall and reinstall are all unchecked. They are manual checks M-01, M-02 and M-14 in `docs/TEST_PLAN.md`. The folder permission for a second Windows account (M-11) is optional now: the staff share one Windows account (PC-25), so it matters only if a second account is ever added. |
| **How to read this guide** | Steps marked **[Not yet verified]** are what the installer is set up to do, read from `electron-builder.yml` and `build/installer.nsh`. Do them with care, and write down what you really see. If it differs, tell the project owner. |

The place where the records are kept (section 4) is the same for every Windows account (ADR 0005). The project owner answered on 2026-12-09 that the office has one computer and the staff share one Windows account (PC-25).

---

## 1. What the computer needs

- Windows 11, 64-bit. The installer is built for x64 only (`npm run dist` uses `--x64`).
- A Windows account that can approve an administrator prompt, just for the install.
- Free disk space: the installer is about 125 MB. The program is larger after it is installed, and the records and backups grow with use. How large they become with real records is not yet known. Leave several gigabytes free.
- A printer set to A4 (see the go-live checklist, `docs/handover/GO_LIVE_CHECKLIST.md`).
- Nothing else. The client installs no Node.js, Python or database program. No internet is needed to install or to use the program.

Windows account names with spaces or Sinhala letters, and the scaling settings 125% and 150%, have **not** been tried.

---

## 2. Before you start

1. Get `Lakshitha-Catering-Setup-1.0.0.exe` from the project owner. Copy it to the computer on a USB drive or another way the project owner chose. [The way the installer is handed over and its checksum are not yet decided.]
2. Check with the project owner that this is the final build. The program's identity (`appId` in `electron-builder.yml`) is how Windows finds the installed program for upgrades and uninstall. If it changes after the first installation, the next installer is treated as a different program: a second copy is installed beside the first, and notification settings start fresh. The records folder does not depend on it. The `appId` is final: `trivistalabs.lakshithacatering` (confirmed by the project owner on 2026-12-10). Every later installer must carry the same value.
3. Close other programs.
4. The staff share one Windows account on the one office computer (PC-25, answered by the project owner on 2026-12-09). Install while signed in to that account.

---

## 3. Run the installer

**Warning.** The installer is **not signed**, because no certificate has been bought. Windows will probably show a blue warning. This is expected. Do not turn off Windows protection to get past it. Use the steps below.

1. Double-click `Lakshitha-Catering-Setup-1.0.0.exe`. **[Not yet verified]**
2. If Windows shows **Windows protected your PC** (SmartScreen):
   1. Press **More info**.
   2. Check that the file name is the installer you were given.
   3. Press **Run anyway**.
   - You see the program's installer window.
   - If **Run anyway** does not appear, the computer's rules may block unsigned programs. Do not change them yourself. Tell the project owner. Write down the exact words on the screen.
3. Windows asks for administrator approval. Approve it. This happens once, because the program is installed for every account on the computer. **[Not yet verified]**
   - If you do not have an administrator account, ask the person who does.
4. Follow the installer pages. It is set to install for everyone who uses the computer (`perMachine: true`). It is not a one-click installer, so it shows pages. **[Not yet verified: the exact pages and whether it offers a choice of folder.]**
5. Press **Finish**.
   - The installer is set to put a **Lakshitha Catering** shortcut on the Desktop and in the Start menu. **[Not yet verified]**
   - Write down what the installer showed, and any error.

**If the installer stops with an error.** Do not run it again and again. Write down the words and the time, and send them to TriVista Labs (see `ADMINISTRATOR_GUIDE.md`, section 9). Nothing in the records folder is removed by a failed install.

### What the installer creates

| What | Where (expected) | Notes |
|---|---|---|
| The program | A **Lakshitha Catering** folder under `C:\Program Files` | Program files only. They are replaced on an upgrade. No records are stored here. **[Not yet verified: the exact folder.]** |
| Shortcuts | Desktop and Start menu, named **Lakshitha Catering** | From `electron-builder.yml`. |
| The records folder | `C:\ProgramData\Lakshitha Catering` | Made by the installer (`build/installer.nsh`). The same folder is used by every Windows account. |
| Permission on the records folder | The local **Users** group may change what is inside | Harmless with one shared account, and it keeps working if an account is added later. Without it, a second Windows account could only read the records. The installer reports the result in its log as "Records folder permission for all Windows accounts". **[Not yet verified]** |
| An uninstaller | In Windows **Settings**, **Apps** | Uninstalling keeps the records (section 9). |

`C:\ProgramData` is hidden in Windows. You do not need to look for it. The program has a **Show in folder** button on its backup page.

---

## 4. Where the records are kept

The program keeps everything in `C:\ProgramData\Lakshitha Catering` (ADR 0005, PC-25). The folder holds:

| Name | What it is |
|---|---|
| `business.db` | The live records. Never copy, move, rename or delete it by hand. |
| `backups` | The backups made by the program. |
| `logs` | Technical log files, for support. |
| `temp` | Working files. The program empties it at each start. |
| `installation.json` | A small marker that tells the program this computer had records before. |
| `instance.lock.db` | A lock file. It stops two Windows accounts opening the records at once. |

The program **refuses to start** if the records folder is on a network drive, or inside a OneDrive, Google Drive, Dropbox or similar synced folder. The messages are in `ADMINISTRATOR_GUIDE.md`, section 10. The program never moves to another folder by itself. There is no setting to change the location. A developer can use a `--data-dir=` switch for test records only. The window title then says **Test records**. Never use it for the client's real records.

---

## 5. First start

1. Open **Lakshitha Catering** from the Desktop shortcut. **[Not yet verified]**
   - You see the first setup screens, or, if the program cannot use the records folder, a message about the records folder (see `ADMINISTRATOR_GUIDE.md`, section 10).
2. Choose one of two ways:
   - **A new installation.** Do the setup: **Business details**, **Staff names**, **Backup folder**, **Preferences**, then **Finish setup**. The steps are in `USER_GUIDE.md`, section 1.1.
   - **A computer that replaces an old one.** On the first screen press **Use a backup from another computer**. Follow `BACKUP_AND_RESTORE.md`, section 8. Do **not** do the setup first.
3. After setup, the program may ask **Who is working?** Choose a name.

**For a real client installation, enter the real business name, address, phone number and invoice terms now or at go-live.** No invoice can be issued until they are filled in (PC-11). See `GO_LIVE_CHECKLIST.md`.

If the program starts and closes straight away, check that the shortcut does not carry a `--remote-debugging-port` or similar switch. The installed program refuses these on purpose, and exits.

---

## 6. Run the self-test

The self-test starts the whole program without a window and checks that its parts are really inside the installed build. It is for the installer person. It does not touch the client's records. It makes its own empty test folder in the Windows temp folder, uses invented records, and removes the folder afterwards.

1. Close the program if it is open.
2. Open **Command Prompt**.
3. Run the program with `--self-test` and keep the answer in a file. A program with windows does not print its answer into the prompt window, so the line below sends it to a file instead. The prompt comes back at once; the self-test keeps working in the background and writes the file when it finishes.

   ```
   "C:\Program Files\Lakshitha Catering\Lakshitha Catering.exe" --self-test > "%TEMP%\self-test-result.txt"
   ```

   The path is the expected one. If you installed elsewhere, use that folder.
4. Wait up to about a minute and a half before opening the file. On the build computer it took a few seconds; the self-test gives up after 90 seconds.
5. Open `%TEMP%\self-test-result.txt` in Notepad.
   - You see one line of text beginning `{"ok":true`.
   - `"packaged":true` means it ran as the installed program.
   - Under `"checks"` there are **8** checks. Each one has a short result:

| Check | What it proves | What a good result looks like |
|---|---|---|
| `nativeModule` | The database engine loads | "SQLite" and a version |
| `migration` | The records are created and prepared | "database version 5" (the current version of the records) |
| `save` | A record, with Sinhala letters, is saved and read back | "saved and read back" |
| `backup` | A backup is made | "1 file" |
| `excel` | An Excel file can be made | A size in bytes |
| `protocol` | The screens are served with their protection, and nothing outside them | "served with its policy" |
| `page` | The screen loads, can reach the program, and cannot reach Node.js | "loaded, connected and isolated" |
| `close` | The records close properly | "records closed" |

6. A failure shows `"ok":false` and an `"error"` that starts with the name of the check. Keep the whole line and send it to TriVista Labs.

Notes:

- The built program (`dist/win-unpacked`, the same files the installer copies) passed all 8 checks on the build computer on 2026-12-09, with `"packaged":true`, "database version 3" (the then-current version; the program now has version 5) and an Excel file of 7,263 bytes. The command above, run from a batch file, returned in about a second and the file held the full answer. This was on the build computer, not on a clean Windows 11 computer. Record the result of yours in the handover report.
- The self-test refuses to run if you give it `--data-dir=` or another folder.
- Windows account permissions: run it with the same Windows account that the staff use, which is the one shared account.

---

## 7. The first backup, and a test restore

A first backup with a tested restore is part of the handover (Project Description). Do this before real records are entered, with invented records, and again at go-live.

1. Open **Settings**, **Backup**, and choose the second backup folder (a folder on a USB drive, or a OneDrive or Google Drive folder). Steps: `BACKUP_AND_RESTORE.md`, section 4.2. **[Not yet verified with a real USB drive or synced folder.]**
2. Open **Backup & restore** and press **Back up now**. You should see "Backup made and checked."
3. Test the restore with the invented records. Add one customer. Press **Back up now**. Add a second customer. Then restore the backup: `BACKUP_AND_RESTORE.md`, section 7. After the restore the second customer should be gone, and the first still there.
   - **Warning.** A restore replaces everything. Do this test only on invented records. If real records already exist, make a backup first and use a different computer.
4. For a stronger test, restore the same backup file on a **second computer**, at the first screen, with **Use a backup from another computer** (`BACKUP_AND_RESTORE.md`, section 8). This has **not** been done yet on a real second computer (M-09).
5. Write the result in `ACCEPTANCE_CHECKLIST.md`.

---

## 8. Upgrading

1. Make a backup first: **Backup & restore**, **Back up now**.
2. Close the program. Make sure nobody else on the computer has it open.
3. Run the **newer** installer. Approve the administrator prompt. **[Not yet verified]** (M-02.)
4. Open the program.
   - The first time, the program makes a safety copy of the records (it appears in the backup list as **Before upgrade**), then prepares the records for the new version, then checks them.
   - You see the program open with all records as before.
5. Check the figures: the number of bookings, and the last invoice number.

If the program cannot make the safety copy, it does not change anything. It says: "This new version must prepare the records first, and that needs a backup. The backup could not be made, so nothing was changed. Free some disk space and try again."

If the records cannot be prepared: "The records could not be prepared for this version. They are unchanged, and a backup was made. Install the previous version again, or contact TriVista Labs."

An older version of the program will not open records made by a newer version. It shows the recovery screen with "the data file was made by a newer version of the app". Install the newer version instead.

The upgrade was tested in automated tests with a test copy (`tests/integration/migrations.test.js`, `app-startup.test.js`). It has not been tried by running one installer over another.

---

## 9. Uninstalling

1. Close the program.
2. Open Windows **Settings**, **Apps**, find **Lakshitha Catering**, and uninstall it. **[Not yet verified]**

**The records stay.** The installer is set not to remove `C:\ProgramData\Lakshitha Catering` or anything in it. Installing the program again finds the same records. This was set in `electron-builder.yml` (`deleteAppDataOnUninstall: false`). It has not been checked on a computer (M-02).

If you want the records gone, for example when a computer is sold, do not delete them by hand without a backup. Take a final backup first. Then ask the project owner.

---

## 10. Moving to a new computer

1. On the old computer, press **Back up now**. Copy the newest backup file to a USB drive, or find it in the second backup folder.
2. Install the program on the new computer (sections 3 to 6).
3. At the first screen, press **Use a backup from another computer**. Choose the backup file. Type **RESTORE**.
4. Follow `BACKUP_AND_RESTORE.md`, section 8. It covers signing in, setting the backup folder again, and raising the invoice number if invoices were given out after the backup was made.

Staff names, passwords, the logo and the settings come back with the backup. The backup folder setting does not, because that folder may not exist on the new computer.

Restoring on a second physical computer has **not** been tested (M-09).

---

## 11. Things never to do

- **Never put the records folder in OneDrive, Google Drive, Dropbox or another synced folder, or on a network drive.** The program will refuse to start. A synced program copies a database in pieces, and can damage it.
- **Never copy `business.db` while the program is open.** The newest changes may be in other files that you would not copy. Use **Back up now** instead.
- **Never delete or move anything in `C:\ProgramData\Lakshitha Catering`.**
- **Never run the program in two Windows accounts at the same time.** The second one is refused with "The program is already open in another Windows account on this computer. Ask that person to close it, then try again. Your records are safe." The staff share one Windows account (PC-25), so this should not happen unless another account is added. Only one person can have the program open at a time.
- **Never turn off Windows protection** to run the installer.
- **Never use `--data-dir=` or the `seed:dev` command on the real computer.**
- **Never put the installer, a backup or the records into the project's public repository.** They hold customer details.

---

## 12. Checklist for the installer person

Tick each box and write the date. Items marked "(M-nn)" are in `docs/TEST_PLAN.md`.

- [ ] Windows 11, 64-bit, administrator available.
- [ ] Installer run. SmartScreen warning seen and its words noted (M-14).
- [ ] Shortcuts on the Desktop and in the Start menu.
- [ ] `C:\ProgramData\Lakshitha Catering` exists.
- [ ] First setup done, or **Use a backup from another computer** used.
- [ ] A change can be saved by a second Windows account, after the first one closes the program (M-11, optional: only if a second Windows account is ever added).
- [ ] `--self-test` result saved: `"ok":true` and 8 checks (section 6).
- [ ] First backup made, second folder chosen, test restore done (section 7).
- [ ] Program closed and opened again: the records are still there (M-01).
- [ ] Printer set to A4 and a test page printed (M-03).
- [ ] Installed version written in the handover report.
