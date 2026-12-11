import {
  backupBeforeMigration, createBackupCatalog, createBackupManager, knownBackupFolders, readMarker, restoreBackup, writeMarker,
} from '../backup/index.js';

/** What the program uses of the backup code. Passed in, so a test can make one part fail. */
export const backupEngine = Object.freeze({
  backupBeforeMigration, createBackupCatalog, createBackupManager, knownBackupFolders, readMarker, restoreBackup, writeMarker,
});
