# 0005. Business data in one machine-wide folder
Status: Accepted. PC-25 was answered by the project owner on 2026-12-09: one computer, one shared Windows account
Date: 2026-12-08, confirmed 2026-12-09

**Context:** Q27: 2-3 people share one computer. It is not known whether they share a Windows account. Electron's default folder is per account, so separate accounts would silently split the records.

**Decision:** `%ProgramData%\Lakshitha Catering`. The installer is per-machine and gives the local Users group permission to modify this folder. A lock held for as long as the program runs stops a second signed-in Windows user from opening the data at the same time. If the folder cannot be used, the program says so and never falls back to another place. `--data-dir=` overrides the path for development and testing. One function resolves the path.

**Alternatives:** Per-user `AppData` is wrong if there are separate accounts. This choice is right for either answer.

**Consequences:** Anyone who can sign in to that computer can copy the data file. That is already true of a shared account. The guides recommend device encryption and a screen lock. Installation needs administrator approval once.

**Verification:** Lock test with two processes. An installation test with a second Windows account (M-11) is needed only if a second account is added later; with one shared account it is optional.

**After PC-25 (2026-12-09):** nothing changes. The folder is right for one shared account, and the Users-group permission keeps it working if an account is added later.
