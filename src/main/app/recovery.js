import path from 'node:path';
import { APP_NAME } from '../../shared/constants.js';
import { toBusinessDate } from '../../shared/dates.js';
import { AppError } from '../domain/errors.js';

/**
 * What staff can do while the records cannot be opened (S-07). Nothing here deletes a file,
 * and nothing happens without a choice made on the screen.
 */
export function createRecovery({ runtime, engine, host, appVersion, clock, logger }) {
  let catalog = null;

  /** Without a usable data folder there is nowhere to restore to, so say what the problem is. */
  function requireFolder() {
    if (!runtime.paths) throw new AppError(runtime.problem.code, runtime.problem.message);
    return runtime.paths;
  }

  function backups() {
    const paths = requireFolder();
    catalog ??= engine.createBackupCatalog({ folders: engine.knownBackupFolders(paths), tempDir: paths.tempDir, logger });
    return catalog;
  }

  /** The page starts again when the records are open, because everything on it has changed. */
  async function finish(work) {
    const result = await work();
    if (runtime.mode === 'ready') host.restartPage();
    return result;
  }

  return {
    bootstrap: () => ({
      mode: 'recovery',
      version: appVersion,
      today: toBusinessDate(clock()),
      businessName: APP_NAME,
      logoUrl: null,
      currencySymbol: 'LKR',
      preferences: null,
      signInRequired: false,
      operators: [],
      operator: null,
      problem: runtime.problem,
    }),

    backups: () => backups().list(),

    async chooseFile() {
      const list = backups();
      const file = await host.pickBackupFile();
      return file ? { token: list.addFile(file), name: path.basename(file) } : null;
    },

    inspect: ({ token }) => backups().inspect(token),

    restore: async ({ token }) => {
      const file = await backups().resolve(token);
      return finish(() => runtime.restore(file));
    },

    retry: () => finish(async () => {
      const { mode, problem } = await runtime.start();
      return { mode, problem };
    }),

    openDataFolder: () => host.openFolder(requireFolder().folder),

    startEmpty: () => finish(async () => {
      const { mode, problem } = await runtime.startEmpty();
      return { mode, problem };
    }),

    quit: () => host.quit(),
  };
}
