import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import Database from 'better-sqlite3';
import { pathsIn, prepareFolders } from '../../src/main/app/paths.js';
import { openRecords, setAside } from '../../src/main/app/startup.js';
import { writeMarker } from '../../src/main/backup/marker.js';
import { backupName } from '../../src/main/backup/names.js';
import { latestVersion, loadMigrations, schemaVersion } from '../../src/main/database/migrator.js';

const clock = () => new Date('2026-12-08T04:30:00Z');

function createFolder(t) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-startup-'));
  const paths = pathsIn(folder);
  prepareFolders(paths);
  const backups = [];
  const opened = [];
  t.after(() => {
    for (const db of opened) if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  async function start(options = {}) {
    const result = await openRecords({
      paths, appVersion: '1.0.0', clock, logger: { info() {}, warn() {}, error() {} },
      engine: { writeMarker, backupBeforeMigration: async () => { backups.push(versionOf(paths.databaseFile)); } },
      ...options,
    });
    if (result.db) opened.push(result.db);
    return result;
  }

  return {
    paths, backups, start,
    /** One record, then closed, like a normal working day. */
    async createRecords() {
      const { db } = await start();
      db.prepare(`INSERT INTO expense_categories (name, search_key, created_at, updated_at)
                  VALUES ('Sample', 'sample', 'x', 'x')`).run();
      db.close();
    },
    listing: () => readdirSync(folder).filter((name) => !/-(wal|shm)$/.test(name)).sort(),
    content: () => hashOf(paths.databaseFile),
  };
}

const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

function versionOf(file) {
  const db = new Database(file, { readonly: true });
  try {
    return schemaVersion(db);
  } finally {
    db.close();
  }
}

/** The program's migrations and one more, as a newer program would have them. */
const CURRENT = latestVersion();
const migrationsWith = (sql) => [...loadMigrations(), { version: CURRENT + 1, name: 'sample', sql, checksum: 'sample' }];
const SAFE_CHANGE = 'CREATE TABLE sample_table (id INTEGER PRIMARY KEY) STRICT;';

function assertRecovery(result, code) {
  assert.equal(result.mode, 'recovery');
  assert.equal(result.problem.code, code);
  assert.ok(result.problem.message.length > 40, 'staff get an explanation');
  assert.doesNotMatch(result.problem.message, /SQLITE|ENOENT|[A-Z]:\\/, 'no technical text');
}

describe('start (section 5)', () => {
  test('the first start creates the database and the marker', async (t) => {
    const folder = createFolder(t);
    const result = await folder.start();
    assert.equal(result.mode, 'ready');
    assert.equal(result.created, true);
    assert.equal(existsSync(folder.paths.markerFile), true);
    assert.deepEqual(folder.backups, [], 'there was nothing to back up');
    result.db.close();
    assert.equal((await folder.start()).created, false);
  });

  test('a missing database goes to recovery and nothing is created (S-07)', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    rmSync(folder.paths.databaseFile);
    const before = readdirSync(folder.paths.folder);
    assertRecovery(await folder.start(), 'DATABASE_MISSING');
    assert.deepEqual(readdirSync(folder.paths.folder), before);
  });

  test('records are reported missing even when the marker was deleted too (S-07)', async (t) => {
    const withBackup = createFolder(t);
    writeFileSync(path.join(withBackup.paths.backupsDir, backupName(clock(), 'daily')), 'x');
    assertRecovery(await withBackup.start(), 'DATABASE_MISSING');

    const withWal = createFolder(t);
    writeFileSync(`${withWal.paths.databaseFile}-wal`, 'the newest records');
    assertRecovery(await withWal.start(), 'DATABASE_MISSING');
    assert.equal(readFileSync(`${withWal.paths.databaseFile}-wal`, 'utf8'), 'the newest records');
  });

  test('a damaged file goes to recovery and is not changed', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    const bytes = readFileSync(folder.paths.databaseFile);
    bytes.fill(0x5a, 4096 * 3, 4096 * 12);
    writeFileSync(folder.paths.databaseFile, bytes);
    const before = folder.content();
    assertRecovery(await folder.start(), 'DATABASE_DAMAGED');
    assert.equal(folder.content(), before);

    writeFileSync(folder.paths.databaseFile, 'This is not a database. '.repeat(100));
    assertRecovery(await folder.start(), 'DATABASE_DAMAGED');
  });

  test('a file cut to nothing does not pass for a first start (S-07)', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    truncateSync(folder.paths.databaseFile, 0);
    assertRecovery(await folder.start(), 'DATABASE_DAMAGED');
  });

  test('a database of another program is refused', async (t) => {
    const folder = createFolder(t);
    const other = new Database(folder.paths.databaseFile);
    other.exec('CREATE TABLE something (id INTEGER)');
    other.close();
    assertRecovery(await folder.start(), 'DATABASE_DAMAGED');
  });

  test('a database from a newer program goes to recovery', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    const newer = await folder.start({ migrations: migrationsWith(SAFE_CHANGE) });
    newer.db.close();
    assertRecovery(await folder.start(), 'DATABASE_NEWER');
    assert.equal(versionOf(folder.paths.databaseFile), CURRENT + 1);
  });
});

describe('upgrade (S-04)', () => {
  test('makes the backup first, then migrates and logs it', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    const { mode, db } = await folder.start({ migrations: migrationsWith(SAFE_CHANGE), appVersion: '1.1.0' });
    assert.equal(mode, 'ready');
    assert.deepEqual(folder.backups, [CURRENT], 'the backup saw the old version');
    assert.equal(schemaVersion(db), CURRENT + 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM expense_categories').get().n, 1);
    assert.equal(db.prepare('SELECT action FROM activity_logs ORDER BY id DESC LIMIT 1').get().action, 'system.upgraded');
  });

  test('a failed backup means no migration', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    const engine = { writeMarker, backupBeforeMigration: async () => { throw new Error('disk full'); } };
    assertRecovery(await folder.start({ engine, migrations: migrationsWith(SAFE_CHANGE) }), 'BACKUP_BEFORE_UPDATE_FAILED');
    assert.equal(versionOf(folder.paths.databaseFile), CURRENT);
    assert.equal((await folder.start()).mode, 'ready', 'the previous version still opens it');
  });

  test('a failing step, or a step that changes the totals, changes nothing', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    const changesTotals = `INSERT INTO activity_logs (action, entity_type, summary, operator, workstation, created_at)
                           VALUES ('sample', 'settings', 'Sample', 'Test', 'test', 'x');`;
    for (const sql of ['SELECT broken;', changesTotals]) {
      assertRecovery(await folder.start({ migrations: migrationsWith(`${SAFE_CHANGE} ${sql}`) }), 'UPDATE_FAILED');
      assert.equal(versionOf(folder.paths.databaseFile), CURRENT);
    }
    const again = await folder.start();
    assert.equal(again.mode, 'ready');
    assert.equal(again.db.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name = 'sample_table'").get().n, 0);
    assert.equal(again.db.prepare('SELECT COUNT(*) AS n FROM activity_logs').get().n, 0);
  });
});

describe('setting old records aside', () => {
  test('moves everything together and deletes nothing', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    writeFileSync(`${folder.paths.databaseFile}-wal`, 'the newest records');
    const before = folder.content();
    const target = setAside(folder.paths, clock);
    assert.equal(path.basename(target), 'Old records set aside 2026-12-08 04-30-00');
    assert.deepEqual(readdirSync(target).sort(), ['business.db', 'business.db-wal', 'installation.json']);
    assert.equal(hashOf(path.join(target, 'business.db')), before);
    assert.equal(existsSync(folder.paths.databaseFile), false);
  });

  test('changes nothing while another program uses the file', async (t) => {
    const folder = createFolder(t);
    await folder.createRecords();
    const { db } = await folder.start();
    const before = folder.listing();
    assert.throws(() => setAside(folder.paths, clock), { code: 'DATABASE_UNAVAILABLE' });
    assert.deepEqual(folder.listing(), before);
    db.close();
  });

  test('an empty system continues after the last invoice number (F-03)', async (t) => {
    const folder = createFolder(t);
    const { db } = await folder.start({ startEmpty: true, highestInvoice: 57 });
    assert.equal(db.prepare("SELECT last_value FROM number_sequences WHERE name = 'invoice'").get().last_value, 57);
    assert.equal(JSON.parse(readFileSync(folder.paths.markerFile, 'utf8')).highestInvoice, 57);
  });
});
