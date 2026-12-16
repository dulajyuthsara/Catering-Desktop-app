# Google Drive: one-time setup by TriVista Labs

For TriVista Labs, not for the client. It takes one Google account of TriVista Labs and costs nothing. Do it once, before the installer for the client is built. Why: `docs/architecture/decisions/0012-google-drive.md`.

The names of the buttons are from Google's pages and can change. **[Not yet done with a real account.]**

## 1. Register the program at Google

1. Open `https://console.cloud.google.com` and sign in with the TriVista Labs account, not the client's.
2. Create a project, for example "Lakshitha Catering".
3. **APIs & Services**, **Library**: find **Google Drive API** and press **Enable**.
4. **Google Auth Platform** (or **OAuth consent screen**), **Get started**: app name "Lakshitha Catering", a support email, audience **External**, and a contact email.
5. **Data access**: add the scope `https://www.googleapis.com/auth/drive.file`. Add no other scope. This one is "non-sensitive", so Google asks for no security review.
6. **Clients**, **Create client**: type **Desktop app**. Download the JSON file.
7. **Audience**, **Test users**: add the test Gmail. In "Testing" only these addresses can connect, and Google ends each connection after 7 days. This is enough for section 3 (M-15).
8. Before the client uses it: **Branding** needs a home page and a privacy policy on a public website of TriVista Labs, the domain under **Authorized domains**, and a developer contact email. The home page describes the program and links to the privacy policy. Upload no logo, because a logo needs a verification. Google lists a terms of service link too.
9. **Audience**: press **Publish app**, so that the status is **In production**. The button stays grey until Branding is complete (seen on 2026-12-16 with empty links). After publishing, disconnect and connect again, because a connection made in "Testing" still ends after 7 days.

## 2. Put the file into the program

1. Rename the downloaded file to `google-oauth.json` and put it in the project folder, beside `package.json`.
2. Never commit it or send it around. Git ignores it.
3. `npm run dev` uses it at once. `npm run dist` packs it into the installer. An installer built without it says "not prepared for Google Drive" in Settings.

## 3. Test with a TriVista test Gmail first (M-15)

Use `npm run dev` (invented records) and a Gmail account made for testing, not the client's.

1. **Settings**, **Backup**: type the test Gmail address and press **Connect Google Drive**.
2. In the browser, sign in with that account and allow the access. Go back to the program. It says "Connected", and "Saved in the Google Drive of ... and checked."
3. On `https://drive.google.com`, the folder "Lakshitha Catering backups" holds the file.
4. Switch the internet off and press **Back up now**: the backup on the computer is made, and the program says that the Drive could not be reached. Switch it on: the file is in the Drive within about 15 minutes.
5. Type one address and sign in with another: nothing is connected.
6. Download the file from the Drive and restore it on another computer or in an empty test folder (`docs/user/BACKUP_AND_RESTORE.md`, section 8).
7. Press **Disconnect**. Delete the test files from the Drive.

Write the date and the results in `docs/TEST_PLAN.md`, M-15. Then connect the client's own Gmail on his computer. He signs in himself.
