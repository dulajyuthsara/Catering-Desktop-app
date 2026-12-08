# Backup and Restore Procedures

## Creating a backup

1. Take the single backup lock. If one is running, mark that another is needed and leave.
2. Check free space in staging and at the destination: at least twice the database size.
3. Snapshot to staging with `db.backup()` or `VACUUM INTO`.
4. Open the snapshot and run the checks. Then close it and make sure the snapshot is one complete file with no `-wal` or `-shm` companions. If there are companions, checkpoint them before hashing.
5. Add supporting assets that the database refers to, such as the logo. Issued PDFs can be rendered again from snapshots, so include them only if the client wants them.
6. Write the manifest and package. Name it by UTC time, for example `lakshitha-20270115T083000Z`, so sorting works and clock changes cannot overwrite a file.
7. For each destination: copy to a temporary name, flush, re-read and compare the hash, rename.
8. Record the result for each destination, in a place that survives a restore of the database.
9. Apply retention. Release the lock. Clean staging, including leftovers from earlier crashes.

## Restoring

1. Staff choose a backup. Show its date, app version and key counts, and say plainly: "Everything entered after this time will be replaced."
2. Copy it to local staging. Work on the copy, because the original may be on a USB drive or be an online-only placeholder.
3. Validate: package structure and safe paths, hashes, SQLite header, `integrity_check`, `foreign_key_check`, expected tables, and schema version. A **newer** schema than the app is refused. An **older** one is migrated in staging.
4. Make and verify a **safety backup** of the current database. If it fails because the current database is damaged, copy the raw files aside (database, `-wal` and `-shm` together, with the app's connection closed) and tell the user. If there is no space, stop.
5. Stop writes, close the database and confirm that it closed.
6. Write a restore marker, then rename the current files aside. Move `-wal` and `-shm` with the database: an old `-wal` next to a restored file can corrupt it.
7. Move the restored file into place, open it, set pragmas and run the checks again.
8. On success, remove the marker and write an audit entry. Ask for the last invoice number given to a customer and move the sequence forward (F-03). Compare physical stock with the restored records.
9. On any failure, put the previous files back, reopen them and explain. If the app died in between, the marker triggers this at the next start.

Never delete the renamed previous files during the restore. Retention removes them later.

## Failure scenarios

| Failure | Required behaviour | Message idea |
|---|---|---|
| No internet | Nothing changes; the copy to the synced folder still works | "OneDrive will upload when online" |
| Cloud folder missing | Local backup succeeds; that destination is marked failed and retried | "The backup folder cannot be found. Choose it again" |
| External drive disconnected | Partial temporary file ignored; other copies unaffected | "The drive was removed. The backup on this computer is safe" |
| Full disk | Stop before removing anything old; the live database keeps priority | "Not enough space. Last good backup: date" |
| Corrupted backup | Refused at validation; the next older one is offered | "This backup is damaged and was not used" |
| Interrupted backup | Temporary files cleaned at next start, then backup retried | None, or the status line |
| Crash during restore | Previous database put back at next start | "The restore did not finish. Your previous data is in use" |
| Newer schema | Refused | "This backup needs a newer version of the program" |
| Restore fails checks | Previous database put back automatically | "The restore was cancelled. Nothing was changed" |
| Live database missing or damaged at start | Stop; offer restore; never create an empty one (S-07) | "The data file has a problem. Choose a backup" |

## Acceptance tests

| ID | Test | Pass |
|---|---|---|
| BK-01 | Back up while records are being written continuously | Snapshot passes checks and matches one committed state |
| BK-02 | One change, then quiet | One backup within the quiet period |
| BK-03 | Changes every minute for 30 minutes | A backup at least every maximum delay |
| BK-04 | Computer off at the daily time | Backup made at the next start |
| BK-05 | Kill the app during copy, repeatedly | No invalid file with a valid name |
| BK-06 | Flip one byte in a backup | Restore refuses it |
| BK-07 | Retention with a failing new backup | Old backups kept |
| BK-08 | Unrelated files in the backup folder | Never touched |
| BK-09 | Configure the live data path inside OneDrive | App refuses |
| RS-01 | Restore on the same computer | Reconciliation equals the manifest |
| RS-02 | Restore on a **different** Windows 11 computer with only the installer and a backup | All records, logo and Sinhala names present; an old invoice reprints |
| RS-03 | Kill the app at each restore step | The app opens on complete old or complete new data, never a mixture |
| RS-04 | Restore an older schema | Migrated, with totals equal |
| RS-05 | Restore a newer schema | Refused, nothing changed |
| RS-06 | Restore a backup older than the last invoice | Next number is past the one staff entered |
| RS-07 | Restore with no network | Works from local or USB copies |

## For the client's guide

Say in plain words what is backed up, how to see the last good backup, how to restore, what is lost (work after that backup), what to do first if the computer is stolen, and to test a restore twice a year.
