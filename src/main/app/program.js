import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_NAME } from '../../shared/constants.js';
import { whileBusy } from './busy-window.js';
import { createCloseFlow } from './close-flow.js';
import { createHost } from './host.js';
import { createIpcBridge } from './ipc-bridge.js';
import { createLogger } from './logger.js';
import { createNotifier } from './notifications.js';
import { overrideFolder, resolveDataFolder } from './paths.js';
import { createDocumentStore, createProtocolHandler, SCHEME, SCHEME_PRIVILEGES } from './protocol.js';
import { createRuntime } from './runtime.js';
import { runSelfTest, SELF_TEST, selfTestFolder } from './self-test.js';
import { createWindows, secureContents, secureSession } from './windows.js';

/**
 * Windows finds the program's notifications by this name. It must equal `appId` in electron-builder.yml
 * (tests/integration/app-program.test.js checks this). Never change it after the first installation.
 */
export const APP_ID = 'trivistalabs.lakshithacatering';

/** SL-4: a debugging port lets any program on this computer read and change the records. Only development may open one. */
const DEBUGGING = ['remote-debugging-port', 'remote-debugging-pipe'];
export const refusesDebugging = ({ packaged, hasSwitch }) => packaged && DEBUGGING.some((name) => hasSwitch(name));

/** SL-3: records in another folder are test records, and the window says so, so nobody types real work into them. */
export const titleFor = (argv) => (overrideFolder(argv) === null ? APP_NAME : `${APP_NAME} - Test records`);

/**
 * Puts the Electron parts together. `engine` is the backup code, and `rendererDir` lets a test
 * show its own page. Neither can be set from the command line.
 */
export function createProgram({ electron, engine, argv, env, rendererDir, title = APP_NAME }) {
  const { app, dialog, ipcMain, powerMonitor, session } = electron;
  const packaged = app.isPackaged;
  const appVersion = app.getVersion();
  const logger = createLogger();
  const documents = createDocumentStore();
  const windows = createWindows({
    electron, packaged, documents, logger, title, boundsFile: path.join(app.getPath('userData'), 'window.json'),
  });
  let unresponsive = false;

  const closeFlow = createCloseFlow({
    askPage() {
      windows.focusMain();
      host.send('close-requested');
    },
    async finish() {
      notifier.stop();
      await whileBusy({
        windows, logger, title: 'Finishing the backup', text: 'Your records are saved. The program closes by itself.',
      }, () => runtime.stop());
    },
    end() {
      windows.main?.destroy();
      app.quit();
    },
  });

  const host = createHost({ electron, windows, documents, closeFlow, logger, restartPage: () => setImmediate(showPage) });
  const runtime = createRuntime({ argv, env, appVersion, host, engine, logger, documents });
  const notifier = createNotifier({ runtime, show: host.notify, send: host.send, logger });
  const bridge = createIpcBridge({
    ipcMain, logger, call: runtime.call, getContents: () => windows.main?.webContents ?? null,
  });

  /** Also after a restore: the operations may have changed, and so has every record on the page. */
  async function showPage() {
    try {
      bridge.connect(runtime.channels());
      await windows.loadMain();
      if (runtime.mode === 'ready') notifier.start();
    } catch (error) {
      logger.error('The interface could not be loaded', { code: error.code, stack: error.stack });
      dialog.showErrorBox(APP_NAME, 'The screens of the program could not be opened. Your records are safe. Install the program again, or contact TriVista Labs.');
      await closeFlow.close();
    }
  }

  async function askToEnd(window) {
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning', title: APP_NAME, message: 'The program is not answering',
      detail: 'Saved records are safe. Anything typed and not saved would be lost.',
      buttons: ['Wait', 'Close the program'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (response === 1) await closeFlow.close();
  }

  function openWindow(options) {
    const window = windows.openMain(options);
    const contents = window.webContents;
    window.on('close', (event) => {
      if (unresponsive) askToEnd(window);
      if (unresponsive || !closeFlow.requested()) event.preventDefault();
    });
    window.on('unresponsive', () => { unresponsive = true; });
    window.on('responsive', () => { unresponsive = false; });
    // Windows is shutting down and waits only a few seconds. A missed backup is made at the next start.
    window.on('session-end', () => {
      closeFlow.setUnsaved(false);
      notifier.stop();
      runtime.stopNow();
    });
    // A page that just loaded has nothing typed into it.
    contents.on('did-navigate', () => {
      unresponsive = false;
      closeFlow.setUnsaved(false);
    });
    contents.on('render-process-gone', async (_event, { reason }) => {
      if (reason === 'clean-exit') return;
      logger.error('The page stopped working', { reason });
      await dialog.showMessageBox(window, {
        type: 'warning', title: APP_NAME, message: 'The screen stopped working and will open again',
        detail: 'Saved records are safe. Check the last thing you typed.', buttons: ['Continue'], noLink: true,
      });
      await showPage();
    });
    // The place in the code only. The text could contain customer details.
    contents.on('console-message', ({ level, sourceId, lineNumber }) => {
      if (level === 'error') logger.warn('The page reported an error', { file: path.basename(sourceId), line: lineNumber });
    });
    if (!packaged) {
      contents.on('before-input-event', (_event, { type, key }) => {
        if (type === 'keyDown' && key === 'F12') contents.toggleDevTools();
      });
    }
    return window;
  }

  return {
    logger, documents, windows, runtime, closeFlow, openWindow, showPage,

    /** Once, after Electron is ready and before the first window. */
    secure() {
      electron.Menu.setApplicationMenu(null);
      secureSession(session.defaultSession, { packaged, logger });
      session.defaultSession.protocol.handle(SCHEME, createProtocolHandler({
        documents, logger, rendererDir, findLogo: (hash) => runtime.services?.desktop.findLogo(hash) ?? null,
      }));
      powerMonitor.on('resume', () => notifier.resume());
    },

    /** Returns false when the records are open in another Windows account and stay there. */
    async openRecords() {
      const start = () => whileBusy({
        windows, logger, title: 'Opening your records', text: 'Please wait. Do not switch off the computer.',
      }, () => runtime.start());
      let state = await start();
      while (state.mode === 'locked') {
        const { response } = await dialog.showMessageBox({
          type: 'info', title: APP_NAME, message: 'The program is already open', detail: state.problem.message,
          buttons: ['Try again', 'Close'], defaultId: 0, cancelId: 1, noLink: true,
        });
        if (response === 1) return false;
        state = await start();
      }
      return true;
    },
  };
}

/** A defect nobody handled. Saved records are complete in the file, so close them and say so. */
function handleDefects({ app, dialog }, { logger, runtime }) {
  let failing = false;
  process.on('uncaughtException', (error) => {
    const reference = randomBytes(3).toString('hex').toUpperCase();
    logger.error('Unexpected failure', { reference, code: error?.code, stack: error?.stack ?? String(error) });
    if (failing) return;
    failing = true;
    runtime.stopNow();
    dialog.showErrorBox(APP_NAME, `Something went wrong and the program has to close. Everything you saved is safe. Open the program again. If this comes back, give TriVista Labs the reference ${reference}.`);
    app.exit(1);
  });
  process.on('unhandledRejection', (error) => {
    logger.error('Unexpected failure in the background', { code: error?.code, stack: error?.stack ?? String(error) });
  });
}

/**
 * Window position and browser cache. Not business data. A test folder gets its own, so a
 * development copy never blocks or disturbs the installed program.
 */
function useProfile(app, { argv, env }) {
  if (overrideFolder(argv) === null) return;
  let folder;
  try {
    folder = path.join(resolveDataFolder({ argv, env }), 'profile');
    mkdirSync(folder, { recursive: true });
  } catch {
    // The folder is refused, and the recovery screen will say why. That screen needs a profile too.
    folder = path.join(os.tmpdir(), 'lakshitha-catering-profile');
    mkdirSync(folder, { recursive: true });
  }
  app.setPath('userData', folder);
}

/** Called once by main.js, before Electron is ready. */
export async function runProgram({ electron, engine, argv = process.argv, env = process.env, rendererDir }) {
  const { app, protocol } = electron;
  const hasSwitch = (name) => app.commandLine.hasSwitch(name)
    || argv.some((argument) => argument === `--${name}` || argument.startsWith(`--${name}=`));
  if (refusesDebugging({ packaged: app.isPackaged, hasSwitch })) {
    app.exit(1);
    return;
  }
  const testing = argv.includes(SELF_TEST);
  const folder = testing ? selfTestFolder(argv) : null;
  const options = testing ? [`--data-dir=${folder}`] : argv;

  protocol.registerSchemesAsPrivileged([SCHEME_PRIVILEGES]);
  app.setAppUserModelId(app.isPackaged ? APP_ID : process.execPath);
  useProfile(app, { argv: options, env });
  // The program decides when to end. Otherwise closing a short message would end it.
  app.on('window-all-closed', () => {});
  if (!testing && !app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  const program = createProgram({ electron, engine, argv: options, env, rendererDir, title: titleFor(argv) });
  app.on('web-contents-created', (_event, contents) => secureContents(contents, program.logger));
  if (testing) {
    await runSelfTest({ electron, program });
    return;
  }
  handleDefects(electron, program);
  app.on('second-instance', () => program.windows.focusMain());
  app.on('will-quit', () => program.runtime.stopNow());

  await app.whenReady();
  program.secure();
  if (!await program.openRecords()) {
    app.quit();
    return;
  }
  program.openWindow();
  await program.showPage();
}
