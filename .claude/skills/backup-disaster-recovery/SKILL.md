---
name: backup-disaster-recovery
description: Implements and reviews consistent SQLite snapshots, daily and change-triggered backups, verification, retention, OneDrive or Google Drive synced folders, USB copies and safe restore. Use for anything that copies, validates, retains or restores business data, or that decides where the live database is stored.
---

# Backup and Disaster Recovery

## Purpose
Ensure that after a crash, theft or mistake, the client can get their records back, and knows honestly how recent they are.

## When to use
Backup creation, scheduling, retention, destinations, restore, pre-migration safety copies, backup status text, or the database location.

## Scope and responsibilities
In: snapshots, verification, scheduling, destinations, retention, restore, recovery guidance.
Out: migration content (`sqlite-database`), installer behaviour (`windows-deployment`), cloud provider APIs other than the client's own Google Drive (`src/main/drive/`, ADR 0012).

## Relevant requirements
Q28 (every day, and updated continuously to the cloud), SR 2 (a copy a few minutes after changes, into a folder that OneDrive or Google Drive for desktop uploads), SR 4.11 (one-click backup and restore, restore tested before handover). Open: provider (PC-16), retention (PC-17), encryption (PC-26), shared Windows account (PC-25).

## Required input
The database path, destination folders, schedule and retention settings, schema version, and supporting assets such as the logo.

## Standards
**Architecture**

```text
live database (local app data, never synced)
  -> snapshot in a local staging folder -> verify -> package with manifest
    -> local backup folder
    -> cloud-synced folder (copy, re-verify, rename)
    -> USB or external drive (on request)
```

- **The live database never sits in OneDrive, Google Drive, Dropbox or a redirected Documents or Desktop folder** (S-06). Sync clients upload the `.db`, `-wal` and `-shm` files at different moments and can lock or replace them, which corrupts or loses data. Check the resolved path at startup.
- **Never copy the open database file.** Recent commits may exist only in the `-wal` file. Use better-sqlite3's `db.backup()` (the SQLite online backup API) or `VACUUM INTO`.
- **Verify before trusting:** open the snapshot, run `integrity_check` and `foreign_key_check`, read the schema version, compare key counts, then close it and record its SHA-256.
- **Publish safely:** copy to a temporary name at the destination, re-read and compare the hash, then rename. A half-written file never carries a valid backup name.
- **Manifest:** app version, schema version, creation time in UTC, trigger, file sizes, hashes, row counts and highest invoice number.

**Schedule.** After a committed change, wait for a quiet period (start with 3 minutes) with a maximum delay (start with 15), so steady work cannot postpone backup forever. Make one daily backup. If the computer was off at that time, make it at the next start. Run one backup at a time. If nothing changed, do not create duplicates.

**Destinations are independent.** A missing cloud folder never stops the local backup. Record each destination's last success and last failure.

**Honest status.** Say "Copied to your OneDrive folder at 14:05. OneDrive uploads it when the internet is available." Never say "Saved to cloud" (S-08). Only a connected Google Drive may be called "Saved in Google Drive and checked", after Google returned the same checksum (ADR 0012). Show a clear warning when the last good backup is over a day old.

**Retention.** Configurable (PC-17). Delete only files listed in the app's own manifests, only after a newer backup has been verified, and never the newest verified one.

**Restore** is the dangerous operation. Validate the selected backup, take a safety backup of the current data, swap files with the database closed, verify, and keep a way back. Full steps: `.claude/skills/backup-disaster-recovery/references/backup-restore-procedures.md`.

## Business rules and invariants
S-04 to S-10, F-03 (after a restore, the invoice sequence must pass numbers already given to customers).

## Workflow
1. Identify what could be lost or overwritten if the step fails halfway.
2. Order the steps so the last good copy always survives.
3. Implement with injected clock, filesystem and paths so that failures can be simulated.
4. Test the failure table, then perform a real restore.
5. Check the status text against what was actually verified.

## Edge cases
No internet; folder missing, renamed or signed out; drive unplugged mid-copy; disk full; corrupted or truncated backup; app killed during backup or restore; backup from a newer app version; failed restore; clock set backwards; OneDrive "online-only" placeholder files that must download before they can be read; two backups in the same second.

## Security considerations
Backups hold every customer's details and the accounts. The cloud copy is as private as the client's cloud account, so explain that and recommend two-step sign-in. If encryption is approved, use an authenticated method, never invent one, and plan for a forgotten passphrase. Treat any file chosen for restore as untrusted. Backups never enter the repository.

## Testing requirements
The acceptance tests in the reference file, with real files. Restore on another computer before handover (SR 7). Creating a backup without restoring it proves nothing.

## Verification checklist
- [ ] Live path checked at startup; a synced location is refused.
- [ ] Snapshot taken under write load and verified.
- [ ] Every failure leaves a good backup and a usable database.
- [ ] Restored totals match the manifest and the reconciliation checks.
- [ ] No text claims more than was verified.

## Definition of done
Failure and restore tests have been executed with recorded evidence, and the backup gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/backup-disaster-recovery/references/backup-restore-procedures.md`
- `docs/ai/BUSINESS_INVARIANTS.md`, `docs/ai/PENDING_CONFIRMATIONS.md`

## Expected output
The change, the failure cases exercised, restore evidence, and the remaining risks in plain words.
