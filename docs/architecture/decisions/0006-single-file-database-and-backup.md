# 0006. Everything that matters is inside one database file
Status: Accepted
Date: 2026-12-08

**Context:** Q28, S-05, S-09. A restore that brings back records but not the logo or old invoices is not a restore.

**Decision:** Logos are stored in the database by content hash. Issued invoices are stored as complete snapshots, and their PDFs can be made again at any time. A backup is a ZIP with two entries, `business.db` (a verified SQLite snapshot) and `manifest.json` (versions, SHA-256, key figures). It is ZIP so that the data can be recovered by hand, without this program.

**Alternatives:** A folder of assets beside the database, which can get out of step. A private container format, which nobody could open in ten years. Encryption waits for PC-26, because a lost passphrase would make every backup useless.

**Consequences:** The database grows a little with each new logo. Backup files are only as private as the place they are kept in.

**Verification:** Tests BK-01 to BK-09 and RS-01 to RS-07.
