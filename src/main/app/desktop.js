import { createHash } from 'node:crypto';
import { access, open } from 'node:fs/promises';
import path from 'node:path';
import { APP_NAME, DEVELOPER } from '../../shared/constants.js';
import { checkFolder } from '../backup/destinations.js';
import { schemaVersion } from '../database/migrator.js';
import { createDocuments } from '../documents/index.js';
import { AppError, validationError } from '../domain/errors.js';
import { imageType } from '../services/settings.service.js';
import { saveExport } from './export-file.js';
import { logoUrl } from './protocol.js';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

/**
 * Operations that need a window, a file dialog or the program itself. The main process opens
 * every dialog and keeps the chosen path. The page gets a result and never sends a path (S-02).
 */
export function createDesktop({ context, services, paths, appVersion, host, documents, restore, logger }) {
  const { settings, operators } = services;
  const printed = createDocuments({ context, services });
  /** Choices made during the first start. Stored only when setup is finished. */
  const setup = { logo: null, folder: '' };
  /** The file saved last, so that staff can be shown where it is. */
  let savedFile = null;

  const active = () => operators.list().filter((operator) => operator.active);

  function requireSetup() {
    if (settings.isSetUp()) throw new AppError('INVALID_STATE', 'The program is already set up. Change this in Settings.');
  }

  async function pickLogo() {
    const file = await host.pickFile({ title: 'Choose the logo', name: 'Pictures', extensions: ['png', 'jpg', 'jpeg'] });
    return file ? readLogo(file) : null;
  }

  function mode() {
    if (!settings.isSetUp()) return 'setup';
    if (operators.signInRequired()) return operators.isSignedIn() ? 'ready' : 'sign_in';
    // PC-15: one name needs no question. With several, whoever starts the program chooses.
    if (!operators.current() && active().length === 1) operators.select({ operatorId: active()[0].id });
    return operators.current() ? 'ready' : 'choose_operator';
  }

  /** Setup is already stored here, so a folder that disappeared is a warning and not a failure. */
  async function useSetupFolder() {
    if (!setup.folder) return null;
    try {
      await services.backup.setSyncedFolder(setup.folder);
      return null;
    } catch (error) {
      logger.warn('The backup folder chosen during setup was refused', { code: error.code });
      return 'Setup is finished. The folder for backup copies could not be used, so choose it again in Backup & restore.';
    }
  }

  const desktop = {
    bootstrap() {
      const current = mode();
      const business = settings.section('business');
      const preferences = settings.section('preferences');
      return {
        mode: current,
        version: appVersion,
        today: context.today(),
        businessName: business.name,
        logoUrl: logoUrl(business.logoHash),
        currencySymbol: preferences.currencySymbol,
        preferences,
        signInRequired: operators.signInRequired(),
        operators: active().map(({ id, name }) => ({ id, name })),
        operator: operators.current(),
        problem: null,
      };
    },

    setUnsaved: ({ unsaved }) => host.setUnsaved(unsaved),
    allowClose: () => host.allowClose(),

    about: () => ({
      name: APP_NAME,
      developer: DEVELOPER,
      version: appVersion,
      databaseVersion: schemaVersion(context.db),
      dataFolder: paths.folder,
    }),

    async chooseLogo() {
      const logo = await pickLogo();
      return logo ? settings.setLogo(logo.bytes) : null;
    },

    async chooseSetupLogo() {
      requireSetup();
      const logo = await pickLogo();
      if (!logo) return null;
      setup.logo = logo;
      return { fileName: logo.fileName, logoUrl: logoUrl(logo.hash) };
    },

    async chooseSetupFolder() {
      requireSetup();
      const folder = await host.pickFolder({ title: 'Choose the folder for backup copies' });
      if (!folder) return null;
      const { ok, message } = checkFolder(folder, paths.folder);
      if (!ok) throw validationError(message);
      setup.folder = folder;
      return { folder, message };
    },

    /** RS-02: a new computer starts with the old records, without inventing a business first. */
    async chooseSetupBackup() {
      requireSetup();
      const file = await host.pickBackupFile();
      if (!file) return null;
      return { token: services.backup.remember(file), inspection: await services.backup.inspect(file) };
    },

    restoreSetupBackup({ token }) {
      requireSetup();
      return desktop.restoreFrom(services.backup.resolve(token));
    },

    /** Returns what `bootstrap` returns, and a `warning` if the backup folder has to be chosen again. */
    async completeSetup(input) {
      requireSetup();
      let warning = null;
      try {
        context.write(() => {
          settings.completeSetup({ ...input, backup: {} });
          if (setup.logo) settings.setLogo(setup.logo.bytes);
        });
        warning = await useSetupFolder();
      } finally {
        // Setup is recorded under the first name. From here on, whoever works chooses their own.
        operators.signOut();
      }
      Object.assign(setup, { logo: null, folder: '' });
      return { ...desktop.bootstrap(), warning };
    },

    /** A stored logo, or the one chosen a moment ago during setup. */
    findLogo(hash) {
      return setup.logo?.hash === hash ? setup.logo : settings.findAsset(hash);
    },

    async listPrinters() {
      return (await host.printers()).map(({ name, displayName }) => ({ name, label: displayName || name }));
    },

    /** Asks where, then makes the file, so closing the window costs nothing. Null when it was closed. */
    async saveFile({ title, name, fileName, extension, make }) {
      const file = await host.pickSaveFile({ title, name, fileName, extension });
      if (!file) return null;
      await saveExport(file, await make(), { recordsFolder: paths.folder });
      savedFile = file;
      return { fileName: path.basename(file) };
    },

    /** The address of the document itself. Print and PDF make it again from the same source. */
    previewDocument(source) {
      const { html, title, fileName } = printed.make(source);
      return { url: documents.put(html), title, fileName };
    },

    /** A document that cannot be made is refused before staff are asked where to save it. */
    savePdf(source) {
      const { html, fileName, landscape = false } = printed.make(source);
      return desktop.saveFile({
        title: 'Save as PDF', name: 'PDF document', fileName, extension: 'pdf', make: () => host.makePdf({ html, landscape }),
      });
    },

    async printDocument(source) {
      const { html, landscape = false } = printed.make(source);
      return { printed: await host.print({ html, landscape, printerName: settings.section('preferences').printerName }) };
    },

    async showSavedFile() {
      try {
        await access(savedFile ?? '');
      } catch {
        throw new AppError('NOT_FOUND', 'The file is no longer where it was saved.');
      }
      host.showFile(savedFile);
    },

    pickFolder: ({ title }) => host.pickFolder({ title }),
    pickBackupFile: () => host.pickBackupFile(),
    /** The browser is in front when Google has answered, so the program comes back to the front. */
    async connectDrive(input) {
      try {
        return await services.backup.connectDrive(input);
      } finally {
        host.focus();
      }
    },
    openBackupFolder: () => host.openFolder(paths.backupsDir),

    /** The page starts again afterwards, because every record on it may be different. */
    async restoreFrom(file) {
      const result = await restore(file);
      host.restartPage();
      return result;
    },
  };
  return desktop;
}

/** Reads one byte more than allowed, so a huge file is refused without loading it. */
async function readLogo(file) {
  const handle = await open(file, 'r');
  try {
    const buffer = Buffer.alloc(MAX_LOGO_BYTES + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > MAX_LOGO_BYTES) throw validationError('The logo file is larger than 2 MB. Choose a smaller picture.');
    const bytes = Buffer.from(buffer.subarray(0, bytesRead));
    const mime = imageType(bytes);
    if (!mime) throw validationError('Choose a PNG or JPEG picture for the logo.');
    return { bytes, mime, hash: createHash('sha256').update(bytes).digest('hex'), fileName: path.basename(file) };
  } finally {
    await handle.close();
  }
}
