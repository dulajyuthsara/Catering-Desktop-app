import path from 'node:path';
import { AppError } from '../domain/errors.js';
import { createPrinting } from './printing.js';

/** What the runtime needs from Electron. The tests use a small stand-in with the same names. */
export function createHost({ electron: { app, dialog, Notification, shell }, windows, documents, closeFlow, restartPage, logger }) {
  const printing = createPrinting({ windows, documents, logger });
  /** Windows forgets the click handler of a notification that nobody refers to. */
  const notifications = new Set();

  async function pick(options) {
    const { canceled, filePaths } = await dialog.showOpenDialog(windows.main, options);
    return canceled ? null : filePaths[0] ?? null;
  }

  const host = {
    send(name, payload) {
      const contents = windows.main?.webContents;
      if (contents && !contents.isDestroyed()) contents.send(name, payload);
    },

    pickFile: ({ title, name, extensions }) => pick({
      title, filters: [{ name, extensions }], properties: ['openFile', 'dontAddToRecent'],
    }),
    pickBackupFile: () => host.pickFile({ title: 'Choose a backup file', name: 'Backups', extensions: ['zip'] }),
    pickFolder: ({ title }) => pick({ title, properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'] }),

    /** Windows asks before it replaces a file. Null when staff close the window. */
    async pickSaveFile({ title, name, fileName, extension }) {
      const { canceled, filePath } = await dialog.showSaveDialog(windows.main, {
        title, defaultPath: path.join(app.getPath('documents'), fileName), filters: [{ name, extensions: [extension] }],
        properties: ['showOverwriteConfirmation', 'dontAddToRecent'],
      });
      if (canceled || !filePath) return null;
      return path.extname(filePath).toLowerCase() === `.${extension}` ? filePath : `${filePath}.${extension}`;
    },
    showFile: (file) => shell.showItemInFolder(file),

    /** Only ever called with a folder of the program, never with a path from the page. */
    async openFolder(folder) {
      if (await shell.openPath(folder) !== '') {
        throw new AppError('FOLDER_NOT_OPENED', `Windows could not open the folder ${folder}. Your records are safe.`);
      }
    },

    printers: () => windows.main.webContents.getPrintersAsync(),
    makePdf: printing.makePdf,
    /** Opens the Windows print window. False when staff close it. */
    print: async (document) => printing.print({ ...document, printers: await host.printers() }),

    notify({ title, body, route }) {
      if (!Notification.isSupported()) return false;
      const notification = new Notification({ title, body });
      const forget = () => notifications.delete(notification);
      notifications.add(notification);
      notification.on('click', () => {
        forget();
        windows.focusMain();
        host.send('navigate', { route });
      });
      notification.on('close', forget);
      notification.on('failed', forget);
      notification.show();
      return true;
    },

    setUnsaved: closeFlow.setUnsaved,
    allowClose: closeFlow.allowClose,
    /** The answer to the page goes out first. */
    quit() {
      setImmediate(closeFlow.close);
    },
    restartPage,
  };
  return host;
}
