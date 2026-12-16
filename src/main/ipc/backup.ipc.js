import { backupToken as token, line, nothing, paging, strict, z } from './fields.js';

/**
 * `backup` and `desktop` are attached after this registration and replaced when the records
 * are opened again, so each handler looks them up. A closed dialog returns null.
 */
export function registerBackup({ define }, services) {
  define('backup:status', nothing, () => services.backup.status());
  define('backup:run', nothing, () => services.backup.run('manual'));
  define('backup:history', strict(paging), (input) => services.backup.history(input));
  define('backup:available', nothing, () => services.backup.available());

  define('backup:chooseSyncedFolder', nothing, async () => {
    const folder = await services.desktop.pickFolder({ title: 'Choose the folder for backup copies' });
    return folder ? services.backup.setSyncedFolder(folder) : null;
  });
  define('backup:clearSyncedFolder', nothing, () => services.backup.setSyncedFolder(''));
  /** Answers when the person has finished at Google, so it can take minutes. Null when it was cancelled. */
  define('backup:connectDrive', strict({ email: line('Enter the Gmail address', 254).pipe(z.email('Enter a full address, such as name@gmail.com')) }),
    (input) => services.desktop.connectDrive(input));
  define('backup:cancelDrive', nothing, () => services.backup.cancelDrive());
  define('backup:disconnectDrive', nothing, () => services.backup.disconnectDrive());
  define('backup:copyToFolder', nothing, async () => {
    const folder = await services.desktop.pickFolder({ title: 'Choose a folder or USB drive for a backup copy' });
    return folder ? services.backup.copyTo(folder) : null;
  });

  define('backup:chooseFile', nothing, async () => {
    const file = await services.desktop.pickBackupFile();
    if (!file) return null;
    return { token: services.backup.remember(file), inspection: await services.backup.inspect(file) };
  });
  define('backup:currentFigures', nothing, () => services.backup.currentFigures());
  define('backup:inspect', strict({ token }), (input) => services.backup.inspect(services.backup.resolve(input.token)));
  define('backup:restore', strict({ token, confirmation: z.literal('RESTORE', 'Type RESTORE to continue') }),
    (input) => services.desktop.restoreFrom(services.backup.resolve(input.token)));
}
