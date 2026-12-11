import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { parseBackupName } from '../backup/names.js';
import { AppError } from '../domain/errors.js';
import { overrideFolder } from './paths.js';
import { START_URL, UI_POLICY } from './protocol.js';

export const SELF_TEST = '--self-test';
const FOLDER = '--self-test-folder=';
const PREFIX = 'lakshitha-selftest-';
const LIMIT_MS = 90_000;

/**
 * The test writes records, so it only works in an empty folder that it created itself. Windows
 * keeps the browser profile open until the process ends. So the first process creates the
 * folder, runs the test in a second one, and removes the folder when that one has ended.
 *
 * @returns {string} the folder, in the second process. The first one ends here.
 */
export function selfTestFolder(argv) {
  if (overrideFolder(argv) !== null) end({ ok: false, error: 'The self-test creates its own folder and refuses any other' });
  const given = argv.find((argument) => argument.startsWith(FOLDER))?.slice(FOLDER.length);
  if (given === undefined) end(runInSecondProcess(argv));
  if (!isOwnFolder(given)) end({ ok: false, error: 'The self-test creates its own folder and refuses any other' });
  return given;
}

export function isOwnFolder(folder) {
  return path.dirname(folder) === os.tmpdir() && path.basename(folder).startsWith(PREFIX)
    && existsSync(folder) && readdirSync(folder).length === 0;
}

function end(result) {
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exit(result.ok ? 0 : 1);
}

function runInSecondProcess(argv) {
  const folder = mkdtempSync(path.join(os.tmpdir(), PREFIX));
  let result;
  try {
    const child = spawnSync(process.execPath, [...argv.slice(1), `${FOLDER}${folder}`], { encoding: 'utf8', timeout: LIMIT_MS });
    const line = child.stdout?.split(/\r?\n/).find((text) => text.startsWith('{'));
    result = line ? JSON.parse(line) : { ok: false, error: `The program ended without a result (${child.error?.code ?? child.status})` };
  } catch (error) {
    result = { ok: false, error: error.message };
  }
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    // Reported below. The folder holds invented records only.
  }
  return { ...result, removed: !existsSync(folder) };
}

/**
 * Starts the complete program without showing a window and prints one JSON line. This is how a
 * packaged build proves that its native module, migrations and pages are really inside it.
 */
export async function runSelfTest({ electron: { app, net }, program }) {
  const { runtime, windows } = program;
  const checks = {};
  const call = async (channel, input) => {
    const result = await runtime.call(channel, input);
    if (!result.ok) throw new AppError(result.error.code, `${channel}: ${result.error.message}`);
    return result.data;
  };

  const steps = {
    nativeModule() {
      const db = new Database(':memory:');
      const version = db.prepare('SELECT sqlite_version() AS version').get().version;
      db.close();
      return `SQLite ${version}`;
    },
    async migration() {
      const { mode, problem } = await runtime.start();
      if (mode !== 'ready') throw new Error(`${problem.code}: ${problem.message}`);
      const setup = { business: { name: 'Self-test', address: '', phone: '', terms: '' }, operators: [{ name: 'Tester' }] };
      await call('setup:complete', setup);
      return `database version ${(await call('app:about')).databaseVersion}`;
    },
    async save() {
      await call('itemCategories:create', { requestId: 'self-test-0001', nameEn: 'Plates', nameSi: 'පිඟන්', description: '' });
      const row = runtime.context.sql('SELECT name_si FROM categories').get();
      if (row?.name_si !== 'පිඟන්') throw new Error('The saved record could not be read back');
      return 'saved and read back';
    },
    async backup() {
      await runtime.services.backup.run('manual');
      const files = readdirSync(runtime.paths.backupsDir).filter((file) => parseBackupName(file) !== null);
      if (files.length === 0) throw new Error('No backup file was made');
      return `${files.length} file`;
    },
    async excel() {
      // ADR 0010: the installer leaves ExcelJS's streaming code out, so an export must still work without it.
      const today = runtime.context.today();
      const bytes = await runtime.services.reports.excel({ key: 'expense-ledger', filters: { from: today, to: today } }).make();
      if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) throw new Error('The Excel file is not a workbook');
      return `${bytes.length} bytes`;
    },
    async protocol() {
      const page = await net.fetch(START_URL);
      if (page.status !== 200) throw new Error(`The start page answered ${page.status}`);
      if (page.headers.get('content-security-policy') !== UI_POLICY) throw new Error('The security policy is missing');
      const outside = await net.fetch(`${START_URL}..%2f..%2fpackage.json`);
      if (outside.status !== 404) throw new Error(`A file outside the interface answered ${outside.status}`);
      return 'served with its policy';
    },
    async page() {
      const window = program.openWindow({ visible: false });
      await program.showPage();
      const seen = await window.webContents.executeJavaScript(`(async () => ({
        bridge: typeof window.api?.app?.bootstrap, require: typeof window.require, process: typeof window.process,
        mode: (await window.api.app.bootstrap()).data?.mode,
      }))()`);
      if (seen.bridge !== 'function' || seen.mode !== 'ready') throw new Error('The page cannot reach the program');
      if (seen.require !== 'undefined' || seen.process !== 'undefined') throw new Error('The page can reach Node.js');
      return 'loaded, connected and isolated';
    },
    async close() {
      await runtime.stop();
      windows.main?.destroy();
      return 'records closed';
    },
  };

  function finish(error) {
    runtime.stopNow();
    const result = { ok: error === null, version: app.getVersion(), packaged: app.isPackaged, electron: process.versions.electron, checks };
    if (error !== null) result.error = error;
    process.stdout.write(`${JSON.stringify(result)}\n`, () => app.exit(result.ok ? 0 : 1));
  }

  let current = 'start';
  try {
    await app.whenReady();
    program.secure();
    for (const [name, run] of Object.entries(steps)) {
      current = name;
      checks[name] = await run();
    }
    finish(null);
  } catch (error) {
    finish(`${current}: ${error.message}`);
  }
}
