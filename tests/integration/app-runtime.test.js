import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { backupEngine } from '../../src/main/app/backup-engine.js';
import { createLogger } from '../../src/main/app/logger.js';
import { createDocumentStore } from '../../src/main/app/protocol.js';
import { createRuntime } from '../../src/main/app/runtime.js';
import { newRequest } from '../helpers/test-app.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
const SETUP = {
  business: { name: 'Test Catering', address: '1 Sample Road', phone: '011 000 0000', terms: '' },
  operators: [{ name: 'Nimal' }, { name: 'Kamala' }],
};

/** Records what it is asked. The schedule has its own tests with the backup code. */
function quietManager() {
  const seen = { changes: 0, started: 0, stopped: 0, folder: '', stop: async () => {} };
  return {
    seen,
    create: () => ({
      start: () => { seen.started += 1; },
      stop: () => { seen.stopped += 1; return seen.stop(); },
      noteChange: () => { seen.changes += 1; },
      setSyncedFolder: async (folder) => { seen.folder = folder; },
    }),
  };
}

/** Programs by folder. All of them must be closed before Windows lets the folder go. */
const running = new Map();

/** The real runtime on a temporary folder. Only the window and the dialogs are replaced. */
function createProgram(t, { folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-runtime-')), engine = {}, argv, ...options } = {}) {
  const data = path.join(folder, 'data');
  const manager = quietManager();
  const asked = { events: [], restarts: 0, quits: 0, opened: [], file: null, chosenFolder: null, unsaved: null };
  const runtime = createRuntime({
    argv: argv ?? [`--data-dir=${data}`], env: {}, appVersion: '1.0.0', logger: createLogger(), documents: createDocumentStore(),
    engine: { ...backupEngine, createBackupManager: manager.create, ...engine },
    host: {
      send: (name) => asked.events.push(name), restartPage: () => { asked.restarts += 1; }, quit: () => { asked.quits += 1; },
      pickFile: async () => asked.file, pickBackupFile: async () => asked.file, pickFolder: async () => asked.chosenFolder,
      openFolder: async (target) => { asked.opened.push(target); }, printers: async () => [{ name: 'P1', displayName: 'Office printer', options: {} }],
      setUnsaved: (value) => { asked.unsaved = value; }, allowClose() {},
    },
    ...options,
  });
  if (!running.has(folder)) running.set(folder, []);
  running.get(folder).push(runtime);
  t.after(() => {
    for (const other of running.get(folder)) other.stopNow();
    rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  });
  const program = {
    folder, data, runtime, manager: manager.seen, asked,
    async call(channel, input) {
      const result = await runtime.call(channel, input);
      assert.ok(result.ok, `${channel}: ${JSON.stringify(result.error)}`);
      return result.data;
    },
    async refuses(channel, input, code) {
      const result = await runtime.call(channel, input);
      assert.equal(result.ok, false, `${channel} should have been refused`);
      assert.equal(result.error.code, code, result.error.message);
      return result.error;
    },
    async setUp() {
      assert.equal((await runtime.start()).mode, 'ready');
      await program.call('setup:complete', SETUP);
      await program.call('session:select', { operatorId: 1 });
    },
    addCategory: (nameEn) => program.call('itemCategories:create', { requestId: newRequest(), nameEn, nameSi: '', description: '' }),
    categories: () => runtime.context.sql('SELECT name_en FROM categories ORDER BY id').all().map((row) => row.name_en),
    /** A real, verified backup file of the records as they are now. */
    async backUp() {
      const { databaseFile, backupsDir, tempDir } = runtime.paths;
      const { name } = await backupEngine.backupBeforeMigration({
        databaseFile, backupsDir, tempDir, appVersion: '1.0.0', now: () => new Date(), logger: { info() {}, warn() {} },
      });
      return path.join(backupsDir, name);
    },
    log: () => readdirSync(path.join(data, 'logs')).map((file) => readFileSync(path.join(data, 'logs', file), 'utf8')).join(''),
  };
  return program;
}

describe('first start', () => {
  test('a new computer can start with a backup instead of a setup (RS-02)', async (t) => {
    const { createBackupManager } = backupEngine;
    const old = createProgram(t);
    await old.setUp();
    await old.addCategory('From the old computer');
    const file = await old.backUp();

    const fresh = createProgram(t, { engine: { createBackupManager } });
    assert.equal((await fresh.runtime.start()).mode, 'ready');
    assert.equal(await fresh.call('setup:chooseBackup'), null, 'closing the dialog is not an error');
    await fresh.refuses('backup:available', undefined, 'SIGN_IN_REQUIRED');
    fresh.asked.file = file;
    const { token, inspection } = await fresh.call('setup:chooseBackup');
    assert.ok(inspection);
    await fresh.refuses('setup:restore', { token, confirmation: 'yes' }, 'VALIDATION');
    await fresh.call('setup:restore', { token, confirmation: 'RESTORE' });
    assert.deepEqual([fresh.categories(), fresh.asked.restarts], [['From the old computer'], 1]);
    const { mode, businessName } = await fresh.call('app:bootstrap');
    assert.deepEqual([mode, businessName], ['choose_operator', 'Test Catering']);

    // From now on there are records, so only the guarded restore in Backup & restore works.
    await fresh.refuses('setup:chooseBackup', undefined, 'INVALID_STATE');
    await fresh.refuses('setup:restore', { token, confirmation: 'RESTORE' }, 'INVALID_STATE');
  });

  test('asks for setup, stores logo and folder with it, and then asks who is working', async (t) => {
    const program = createProgram(t);
    await program.runtime.start();
    const first = await program.call('app:bootstrap');
    assert.equal(first.mode, 'setup');
    assert.deepEqual(first.operators, []);
    assert.equal(first.logoUrl, null);
    await program.refuses('items:list', {}, 'SIGN_IN_REQUIRED');

    program.asked.file = path.join(program.folder, 'logo.png');
    program.asked.chosenFolder = path.join(program.folder, 'copies');
    writeFileSync(program.asked.file, PNG);
    mkdirSync(program.asked.chosenFolder);
    const logo = await program.call('setup:chooseLogo');
    assert.equal(logo.fileName, 'logo.png');
    assert.match(logo.logoUrl, /^app:\/\/ui\/logo\/[0-9a-f]{64}$/);
    assert.deepEqual(program.runtime.services.desktop.findLogo(logo.logoUrl.slice(-64)).bytes, PNG, 'shown before it is stored');
    assert.equal((await program.call('setup:chooseSyncedFolder')).folder, program.asked.chosenFolder);
    assert.equal(program.manager.folder, '', 'nothing is stored before setup is finished');

    const done = await program.call('setup:complete', SETUP);
    assert.equal(done.warning, null);
    assert.equal(done.mode, 'choose_operator');
    assert.equal(done.logoUrl, logo.logoUrl);
    assert.equal(done.businessName, 'Test Catering');
    assert.deepEqual(done.operators.map(({ name }) => name).sort(), ['Kamala', 'Nimal']);
    assert.equal(done.operator, null);
    assert.equal(program.manager.folder, program.asked.chosenFolder);

    await program.refuses('itemCategories:create', { requestId: newRequest(), nameEn: 'Plates', nameSi: '', description: '' }, 'NO_OPERATOR');
    await program.refuses('setup:chooseLogo', undefined, 'INVALID_STATE');
    await program.refuses('setup:complete', SETUP, 'INVALID_STATE');
    await program.call('session:select', { operatorId: 1 });
    assert.deepEqual((await program.call('app:bootstrap')).operator, { id: 1, name: 'Nimal' });
  });

  test('one person needs no question', async (t) => {
    const program = createProgram(t);
    await program.runtime.start();
    const done = await program.call('setup:complete', { ...SETUP, operators: [{ name: 'Nimal' }] });
    assert.equal(done.mode, 'ready');
    assert.deepEqual(done.operator, { id: 1, name: 'Nimal' });
  });

  test('refuses a wrong logo and a folder of the program itself', async (t) => {
    const program = createProgram(t);
    await program.runtime.start();
    program.asked.file = path.join(program.folder, 'logo.png');
    writeFileSync(program.asked.file, '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await program.refuses('setup:chooseLogo', undefined, 'VALIDATION');
    writeFileSync(program.asked.file, Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]));
    await program.refuses('setup:chooseLogo', undefined, 'VALIDATION');
    program.asked.chosenFolder = path.join(program.data, 'backups');
    await program.refuses('setup:chooseSyncedFolder', undefined, 'VALIDATION');
    program.asked.file = null;
    assert.equal(await program.call('setup:chooseLogo'), null, 'closing the dialog is not an error');
  });
});

describe('normal work', () => {
  test('a saved change starts the backup timer and refreshes the page; a refusal does not', async (t) => {
    const program = createProgram(t);
    await program.setUp();
    const before = program.manager.changes;
    program.asked.events.length = 0;
    await program.addCategory('Plates');
    assert.equal(program.manager.changes, before + 1);
    assert.deepEqual(program.asked.events, ['data-changed']);
    await program.refuses('itemCategories:create', { requestId: newRequest(), nameEn: '', nameSi: '', description: '' }, 'VALIDATION');
    assert.equal(program.manager.changes, before + 1);
  });

  test('the page reports unsaved work and opens only folders of the program', async (t) => {
    const program = createProgram(t);
    await program.setUp();
    await program.call('app:setUnsaved', { unsaved: true });
    assert.equal(program.asked.unsaved, true);
    await program.refuses('app:setUnsaved', { unsaved: 'yes' }, 'VALIDATION');
    await program.refuses('app:openBackupFolder', { folder: 'C:\\Windows' }, 'VALIDATION');
    await program.call('app:openBackupFolder');
    assert.deepEqual(program.asked.opened, [path.join(program.data, 'backups')]);
    assert.deepEqual(await program.call('settings:printers'), [{ name: 'P1', label: 'Office printer' }]);
    assert.equal((await program.call('app:about')).dataFolder, program.data);
  });

  test('the log has no names, numbers or passwords after real work', async (t) => {
    const program = createProgram(t);
    await program.setUp();
    await program.call('operators:setPassword', { id: 1, password: 'sample-password' });
    await program.runtime.stop();
    const log = program.log();
    assert.match(log, /"message":"Started"/);
    assert.doesNotMatch(log, /Nimal|Kamala|Test Catering|011 000|sample-password/);
  });

  test('stopping waits for the backup, but not for ever, and then closes everything', async (t) => {
    const program = createProgram(t, { stopLimitMs: 100 });
    await program.setUp();
    await program.addCategory('Plates');
    program.manager.stop = () => new Promise(() => {});
    await program.runtime.stop();
    assert.equal(program.manager.stopped, 1);
    assert.equal(existsSync(path.join(program.data, 'business.db-wal')), false, 'everything is in the main file');
    await program.refuses('app:bootstrap', undefined, 'BUSY');

    const next = createProgram(t, { folder: program.folder });
    assert.equal((await next.runtime.start()).mode, 'ready', 'the lock was released');
    assert.deepEqual(next.categories(), ['Plates']);
  });

  test('a second copy is told that the records are in use', async (t) => {
    const program = createProgram(t);
    await program.setUp();
    const second = createProgram(t, { folder: program.folder });
    const state = await second.runtime.start();
    assert.equal(state.mode, 'locked');
    assert.equal(state.problem.code, 'DATA_IN_USE');
    program.runtime.stopNow();
    assert.equal((await second.runtime.start()).mode, 'ready');
  });
});

describe('restore while working (S-09)', () => {
  test('brings back the old records and starts the page again', async (t) => {
    const program = createProgram(t);
    await program.setUp();
    await program.addCategory('Plates');
    const file = await program.backUp();
    await program.addCategory('Entered later');

    const restoring = program.runtime.services.desktop.restoreFrom(file);
    await program.refuses('app:bootstrap', undefined, 'BUSY');
    const result = await restoring;
    assert.equal(result.restored, true);
    assert.deepEqual(program.categories(), ['Plates']);
    assert.equal(program.asked.restarts, 1);
    assert.equal(program.manager.started, 2, 'backups run again');
  });

  test('a refused backup changes nothing, and the same person goes on', async (t) => {
    const program = createProgram(t);
    await program.setUp();
    await program.addCategory('Plates');
    const file = path.join(program.folder, 'broken.zip');
    writeFileSync(file, 'not a backup');
    await assert.rejects(program.runtime.services.desktop.restoreFrom(file), (error) => /Nothing was changed/.test(error.message));
    assert.deepEqual(program.categories(), ['Plates']);
    assert.equal(program.asked.restarts, 0);
    assert.equal((await program.call('app:bootstrap')).operator.name, 'Nimal');
    await program.addCategory('Cups');
  });

  test('does not start while a backup is stuck', async (t) => {
    const program = createProgram(t, { stopLimitMs: 100 });
    await program.setUp();
    const file = await program.backUp();
    program.manager.stop = () => new Promise(() => {});
    await assert.rejects(program.runtime.restore(file), { code: 'BACKUP_RUNNING' });
    await program.addCategory('Still working');
  });

  test('closing the window waits for a restore that is running', async (t) => {
    const program = createProgram(t);
    await program.setUp();
    await program.addCategory('Plates');
    const file = await program.backUp();
    const restoring = program.runtime.restore(file);
    await Promise.all([program.runtime.stop(), restoring]);
    const next = createProgram(t, { folder: program.folder });
    assert.equal((await next.runtime.start()).mode, 'ready');
    assert.deepEqual(next.categories(), ['Plates']);
  });
});

describe('with the real backup manager', () => {
  const real = { engine: { createBackupManager: backupEngine.createBackupManager } };

  test('closing makes the last backup, and the next start has nothing to repeat', async (t) => {
    // Backup names have whole seconds, and a change in the same second counts as not saved yet.
    let now = Date.parse('2026-12-08T04:30:00.500Z');
    const clock = () => new Date(now);
    const program = createProgram(t, { ...real, clock });
    await program.setUp();
    await program.addCategory('Plates');
    assert.equal((await program.call('backup:status')).changesWaiting, true);
    now += 5_000;
    await program.runtime.stop();
    const backups = readdirSync(path.join(program.data, 'backups'));
    assert.ok(backups.some((name) => name.endsWith('-shutdown.zip')), backups.join());

    now += 60_000;
    const next = createProgram(t, { ...real, clock, folder: program.folder });
    await next.runtime.start();
    assert.equal((await next.call('backup:status')).changesWaiting, false);
  });

  test('a restore through the page channel brings the records back', async (t) => {
    const program = createProgram(t, real);
    await program.setUp();
    await program.addCategory('Plates');
    assert.equal((await program.call('backup:run')).ok, true);
    const [backup] = await program.call('backup:available');
    await program.addCategory('Entered later');
    await program.refuses('backup:restore', { token: backup.token }, 'VALIDATION');
    const result = await program.call('backup:restore', { token: backup.token, confirmation: 'RESTORE' });
    assert.equal(result.restored, true);
    assert.deepEqual(program.categories(), ['Plates']);
    assert.equal(program.asked.restarts, 1);
    assert.ok(program.asked.events.includes('backup-changed'));
  });
});

describe('recovery screen (S-07)', () => {
  async function createLoss(t) {
    const before = createProgram(t);
    await before.setUp();
    await before.addCategory('Plates');
    await before.backUp();
    await before.runtime.stop();
    const marker = path.join(before.data, 'installation.json');
    backupEngine.writeMarker(marker, { ...backupEngine.readMarker(marker), highestInvoice: 57 });
    rmSync(path.join(before.data, 'business.db'));
    const program = createProgram(t, { folder: before.folder });
    assert.equal((await program.runtime.start()).mode, 'recovery');
    return program;
  }

  test('explains the problem and offers nothing else', async (t) => {
    const program = await createLoss(t);
    const bootstrap = await program.call('app:bootstrap');
    assert.equal(bootstrap.mode, 'recovery');
    assert.equal(bootstrap.problem.code, 'DATABASE_MISSING');
    await program.refuses('items:list', {}, 'UNKNOWN_METHOD');
    assert.deepEqual(program.runtime.channels(), [
      'app:bootstrap', 'recovery:backups', 'recovery:chooseFile', 'recovery:inspect', 'recovery:openDataFolder',
      'recovery:quit', 'recovery:restore', 'recovery:retry', 'recovery:startEmpty',
    ]);
    assert.equal((await program.call('recovery:retry')).problem.code, 'DATABASE_MISSING');
    await program.call('recovery:openDataFolder');
    assert.deepEqual(program.asked.opened, [program.data]);
    await program.call('recovery:quit');
    assert.equal(program.asked.quits, 1);
  });

  test('restores a listed backup, only by its token and with the typed word', async (t) => {
    const program = await createLoss(t);
    const [backup] = await program.call('recovery:backups');
    assert.equal(JSON.stringify(backup).includes(program.data.replaceAll('\\', '\\\\')), false, 'the page gets no path');
    assert.equal((await program.call('recovery:inspect', { token: backup.token })).restorable, true);
    await program.refuses('recovery:restore', { token: backup.token }, 'VALIDATION');
    await program.refuses('recovery:restore', { token: backup.token, confirmation: 'restore' }, 'VALIDATION');
    await program.refuses('recovery:restore', { token: 'unknown-token', confirmation: 'RESTORE' }, 'NOT_FOUND');
    await program.refuses('recovery:restore', { token: 'C:\\file.zip', confirmation: 'RESTORE' }, 'VALIDATION');
    assert.equal((await program.call('recovery:restore', { token: backup.token, confirmation: 'RESTORE' })).restored, true);
    assert.equal(program.runtime.mode, 'ready');
    assert.equal(program.asked.restarts, 1);
    assert.deepEqual(program.categories(), ['Plates']);
  });

  test('a file chosen in the dialog gets a token too', async (t) => {
    const program = await createLoss(t);
    program.asked.file = path.join(program.folder, 'other.zip');
    writeFileSync(program.asked.file, 'not a backup');
    const chosen = await program.call('recovery:chooseFile');
    assert.equal(chosen.name, 'other.zip');
    assert.equal((await program.call('recovery:inspect', { token: chosen.token })).restorable, false);
    program.asked.file = null;
    assert.equal(await program.call('recovery:chooseFile'), null);
  });

  test('starts empty only with the typed words, keeps every old file and the invoice number', async (t) => {
    const program = await createLoss(t);
    await program.refuses('recovery:startEmpty', { confirmation: 'yes' }, 'VALIDATION');
    assert.equal((await program.call('recovery:startEmpty', { confirmation: 'START EMPTY' })).mode, 'ready');
    assert.equal((await program.call('app:bootstrap')).mode, 'setup');
    assert.equal(program.runtime.services.settings.get().invoiceNumbering.lastValue, 57);
    const aside = readdirSync(program.data).find((name) => name.startsWith('Old records set aside'));
    assert.deepEqual(readdirSync(path.join(program.data, aside)), ['installation.json']);
    assert.equal(readdirSync(path.join(program.data, 'backups')).length, 1, 'backups stay');
  });

  test('a synced or unusable folder is explained, and nothing can be started there', async (t) => {
    const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-runtime-'));
    const target = path.join(folder, 'OneDrive', 'data');
    const program = createProgram(t, { folder, argv: [`--data-dir=${target}`] });
    assert.equal((await program.runtime.start()).problem.code, 'DATA_FOLDER_SYNCED');
    await program.refuses('recovery:backups', undefined, 'DATA_FOLDER_SYNCED');
    await program.refuses('recovery:openDataFolder', undefined, 'DATA_FOLDER_SYNCED');
    await program.refuses('recovery:startEmpty', { confirmation: 'START EMPTY' }, 'INVALID_STATE');
    assert.equal(existsSync(target), false);
  });
});
