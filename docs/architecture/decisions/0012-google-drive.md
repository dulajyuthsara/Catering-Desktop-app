# ADR 0012: Backups go straight into the client's Google Drive

- Status: Accepted (2026-12-16)
- Source: client request, relayed by the project owner on 2026-12-16: "The client need to backup to the google drive. So set a input box to add his gmail and connect to the drive and backing up." Builds on PC-16 ("drive") and Q28.

## Context

Until now a backup was copied into a folder, and Google's own desktop program sent it to the internet. That needs a second program, and this program could never see whether the file arrived (S-08). The client wants to type his Gmail address and have it work.

A Gmail address alone opens nothing. Google lets a program into a Drive only after the owner signs in at Google and gives permission.

## Decision

1. **Sign-in in the normal browser**, as Google requires of desktop programs (RFC 8252): PKCE, a random `state`, and a return address on 127.0.0.1 that exists only while the program waits. The program never sees the password. The typed address fills in the account at Google. If another account signs in, the permission is ended and nothing is connected.
2. **The smallest permission, `drive.file`.** The program can use only the files it made. It cannot list or read anything else in the Drive.
3. **The key to the Drive** is encrypted by Windows (`safeStorage`) and kept in `google-drive.json` beside the database. It is not in the database, so it is in no backup, and a restore does not change the connection.
4. **After the backup on this computer, never instead of it.** The Drive copy is the last step of a run. A failure is reported and tried again every 15 minutes with the same checked file. Closing the program waits at most 15 seconds for it.
5. **"Saved in Google Drive and checked" is said only after Google returned the SHA-256 (or MD5) of the same bytes.** This is the one exception in S-08. For folders nothing changes.
6. **Retention** is the rule of PC-17. Expired copies go to the bin of the Drive, where Google keeps them for 30 days.
7. **Network:** only `src/main/app/host.js` can reach the internet, in its own session without a store, and only for this. The window's session still refuses every other address.
8. **No new dependency.** Six documented HTTPS calls do not need Google's large client library.
9. **The program's own name at Google** (client ID and secret of a "Desktop app") is in `google-oauth.json`, packed into the installer and ignored by Git. Google says that this secret cannot be kept secret in a desktop program; PKCE and the owner's sign-in protect the Drive. It stays out of the public repository so that nobody else uses TriVista's quota and name. Without the file everything else works, and Settings says "not prepared".

## Alternatives

- **Only the synced folder:** stays available (USB drive, OneDrive), but does not do what was asked.
- **Gmail address and password in the program:** refused. Google does not allow it, and the program must not hold passwords.
- **A service account or TriVista's own Drive:** the client's records would be in somebody else's account.

## Consequences

- TriVista Labs must register the program at Google once (`docs/handover/GOOGLE_DRIVE_SETUP.md`). While that registration is in "Testing", Google ends every permission after 7 days, so it must be set to "In production" before handover.
- Backups in the Drive are not encrypted (PC-26). They are as private as the Google account.
- Results of the Drive are kept in `google-drive.json` (the last success and the current problem), not in `backup_logs`. No schema change.
- The connection belongs to one Windows account (PC-25). Under another one the program asks to connect again.

## Verification

`tests/integration/google-drive.test.js` (17 tests, against a stand-in for Google, including a restore from the Drive copy) and `tests/e2e/google-drive.spec.js` (3 tests in the real window). The real Google servers were reached with an invalid client ID and refused it as expected. A real account: manual test M-15.
