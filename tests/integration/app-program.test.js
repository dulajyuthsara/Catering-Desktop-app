import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { backupEngine } from '../../src/main/app/backup-engine.js';
import { acquireDataLock } from '../../src/main/app/data-lock.js';
import { createHost } from '../../src/main/app/host.js';
import { pathsIn, prepareFolders } from '../../src/main/app/paths.js';
import { APP_ID, createProgram, refusesDebugging, titleFor } from '../../src/main/app/program.js';

class FakeWindow extends EventEmitter {
  constructor() {
    super();
    this.webContents = Object.assign(new EventEmitter(), { isDestroyed: () => false });
  }
  async loadURL() {}
  show() {}
  destroy() {}
}

describe('start-up switches (SL-3, SL-4)', () => {
  test('a debugging port is refused in the installed program, and test records say so in the title', () => {
    const given = (names) => (name) => names.includes(name);
    assert.equal(refusesDebugging({ packaged: true, hasSwitch: given(['remote-debugging-port']) }), true);
    assert.equal(refusesDebugging({ packaged: true, hasSwitch: given(['remote-debugging-pipe']) }), true);
    assert.equal(refusesDebugging({ packaged: false, hasSwitch: given(['remote-debugging-port']) }), false, 'development may debug');
    assert.equal(refusesDebugging({ packaged: true, hasSwitch: given([]) }), false);
    assert.equal(titleFor([]), 'Lakshitha Catering');
    assert.equal(titleFor(['--data-dir=C:\\Test folder']), 'Lakshitha Catering - Test records');
  });

  test('the program and its installer carry the same permanent identity', () => {
    const builder = readFileSync(new URL('../../electron-builder.yml', import.meta.url), 'utf8');
    const appId = builder.match(/^appId:\s*(\S+)\s*$/m)?.[1];
    assert.equal(appId, APP_ID, 'otherwise Windows files the notifications under a name the installer does not know');
    // Windows accepts at most 128 characters and no spaces ("Company.Product").
    assert.match(APP_ID, /^[A-Za-z0-9]+(\.[A-Za-z0-9]+)+$/);
    assert.ok(APP_ID.length <= 128);
  });
});

describe('a second Windows account', () => {
  test('gets an explanation, can try again, and never opens the records meanwhile', async (t) => {
    const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-program-'));
    const paths = pathsIn(folder);
    prepareFolders(paths);
    const firstUser = acquireDataLock(paths.lockFile);
    const answers = [];
    const boxes = [];
    const program = createProgram({
      engine: backupEngine, argv: [`--data-dir=${folder}`], env: {},
      electron: {
        app: { isPackaged: true, getVersion: () => '1.0.0', getPath: () => folder, quit() {} },
        dialog: { showMessageBox: async (options) => { boxes.push(options); return answers.shift()(); } },
        BrowserWindow: FakeWindow, ipcMain: { handle() {} }, powerMonitor: new EventEmitter(), screen: {}, session: {}, Notification: class {}, shell: {},
      },
    });
    t.after(() => {
      program.runtime.stopNow();
      firstUser.release();
      rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    });

    answers.push(() => ({ response: 1 }));
    assert.equal(await program.openRecords(), false, 'Close ends the program');
    assert.match(boxes[0].detail, /another Windows account.*Your records are safe/);
    assert.equal(program.runtime.mode, 'locked');

    answers.push(() => ({ response: 0 }), () => { firstUser.release(); return { response: 0 }; });
    assert.equal(await program.openRecords(), true, 'Try again works once the other person has closed it');
    assert.equal(boxes.length, 3);
    assert.equal(program.runtime.mode, 'ready');
  });
});

describe('Windows side of the program', () => {
  function createFakeHost({ supported = true, picked = null, openResult = '' } = {}) {
    const shown = [];
    class Notification extends EventEmitter {
      static isSupported() { return supported; }
      constructor(options) { super(); this.options = options; }
      show() { shown.push(this); }
    }
    const sent = [];
    const dialogs = [];
    let focused = 0;
    const host = createHost({
      electron: {
        Notification, shell: { openPath: async () => openResult },
        dialog: { showOpenDialog: async (_window, options) => { dialogs.push(options); return { canceled: picked === null, filePaths: picked ? [picked] : [] }; } },
      },
      windows: { main: { webContents: { isDestroyed: () => false, send: (...args) => sent.push(args) } }, focusMain: () => { focused += 1; } },
      closeFlow: { setUnsaved() {}, allowClose() {}, close() {} }, restartPage() {},
    });
    return { host, shown, sent, dialogs, focused: () => focused };
  }

  test('a click on a reminder brings the program forward and opens its screen (Q12)', () => {
    const { host, shown, sent, focused } = createFakeHost();
    assert.equal(host.notify({ title: '40 plates due back', body: 'Due today', route: 'rentals/returns' }), true);
    assert.deepEqual(shown[0].options, { title: '40 plates due back', body: 'Due today' });
    shown[0].emit('click');
    assert.equal(focused(), 1);
    assert.deepEqual(sent, [['navigate', { route: 'rentals/returns' }]]);
    assert.equal(createFakeHost({ supported: false }).host.notify({ title: 'x', body: 'x', route: 'x' }), false);
  });

  test('dialogs give a path to the main process, or null when closed', async () => {
    assert.equal(await createFakeHost().host.pickFolder({ title: 'Folder' }), null);
    const { host, dialogs } = createFakeHost({ picked: 'D:\\backup.zip' });
    assert.equal(await host.pickBackupFile(), 'D:\\backup.zip');
    assert.deepEqual(dialogs[0].filters, [{ name: 'Backups', extensions: ['zip'] }]);
  });

  test('a folder that Windows cannot open is reported', async () => {
    await createFakeHost().host.openFolder('C:\\data');
    await assert.rejects(createFakeHost({ openResult: 'Failed to open path' }).host.openFolder('C:\\data'), { code: 'FOLDER_NOT_OPENED' });
  });
});
