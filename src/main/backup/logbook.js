import { listPage, toRecord } from '../repositories/query.js';

const COLUMNS = `backup_name, trigger_type, destination, folder, status, error_code, message, size_bytes, sha256,
  app_version, schema_version, finished_at`;

/** The activity entry for a backup that a person asked for. */
export const BACKUP_REQUESTED = 'backup.requested';

const VALUES = `:backupName, :triggerType, :destination, :folder, :status, :errorCode, :message, :sizeBytes, :sha256,
  :appVersion, :schemaVersion, :finishedAt`;

/** One row per destination and attempt. Also used for databases that are not open in the program. */
export function insertBackupRow(db, row) {
  db.prepare(`INSERT INTO backup_logs (${COLUMNS}) VALUES (${VALUES})`)
    .run({ errorCode: '', message: '', sizeBytes: null, sha256: '', ...row });
}

/** The row for a copy that was verified in its folder. */
export const successRow = ({ packed, copy, destination, folder, message, finishedAt }) => ({
  backupName: copy.name, triggerType: packed.manifest.trigger, destination, folder, status: 'success', message,
  sizeBytes: copy.sizeBytes, sha256: packed.sha256, appVersion: packed.manifest.appVersion,
  schemaVersion: packed.manifest.schemaVersion, finishedAt,
});

/** Every row in the order it was written, for carrying over into restored records. */
export const readBackupRows = (db) => db.prepare(`SELECT ${COLUMNS} FROM backup_logs ORDER BY id`).all().map(toRecord);

/**
 * The restored records know only the backups made before them. Rows they do not have yet
 * are added, so staff still see every backup and failure since then.
 */
export function mergeBackupRows(db, rows) {
  const known = db.prepare(`SELECT 1 FROM backup_logs WHERE backup_name = :backupName AND destination = :destination
    AND folder = :folder AND status = :status AND finished_at = :finishedAt`);
  const missing = rows.filter(({ backupName, destination, folder, status, finishedAt }) => (
    !known.get({ backupName, destination, folder, status, finishedAt })));
  for (const row of missing) insertBackupRow(db, row);
  return missing.length;
}

export function createLogbook(context) {
  const newest = (destination, folder, status) => toRecord(context.sql(
    `SELECT id, ${COLUMNS} FROM backup_logs WHERE destination = ? AND folder = ? AND status = ? ORDER BY id DESC LIMIT 1`,
  ).get(destination, folder, status));

  return {
    /** Not a business change, so there is no activity entry and no new backup because of it. */
    add: (row) => insertBackupRow(context.db, row),

    lastSuccess: (destination, folder) => newest(destination, folder, 'success'),
    lastFailure: (destination, folder) => newest(destination, folder, 'failed'),

    /**
     * The first and last recorded change after an instant, or null. Every business change has
     * an activity entry (S-03). Asking for a backup is recorded too, but needs no backup itself.
     */
    changesSince(instant) {
      const { first, last } = context.sql(
        'SELECT MIN(created_at) AS first, MAX(created_at) AS last FROM activity_logs WHERE created_at > ? AND action <> ?',
      ).get(instant, BACKUP_REQUESTED);
      return first === null ? null : { first, last };
    },

    /** For the window, so without folder paths. */
    list: (filter) => listPage(context, {
      select: 'id, backup_name, trigger_type, destination, status, error_code, message, size_bytes, app_version, finished_at',
      from: 'backup_logs',
      conditions: [],
      order: 'ORDER BY id DESC',
      filter,
    }),
  };
}
