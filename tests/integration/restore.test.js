import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { inspectBackup, readMarker, restoreBackup } from '../../src/main/backup/index.js';
import { jobs } from '../../src/main/backup/jobs.js';
import { openDatabase } from '../../src/main/database/connection.js';
import { checkReconciliation, checkStructure, keyFigures } from '../../src/main/database/integrity.js';
import { latestVersion, loadMigrations, migrate } from '../../src/main/database/migrator.js';
import { at, createOffice, makeDataFolder, makeFolder, pathsIn } from '../helpers/backup-office.js';

const CHILD = fileURLToPath(new URL('../helpers/backup-child.js', import.meta.url));
const HEALTHY_STEPS = ['verify', 'protect', 'prepare', 'copy_previous', 'replace', 'check', 'finish'];
const DAMAGED_STEPS = ['set_aside', 'set_aside-wal', 'replace', 'check', 'finish'];

const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const business = ({ counts: { activity_logs: _entries, ...counts }, ...totals }) => ({ counts, ...totals });

/** A backup with one bill, and then records with a second bill and an expense. */
async function officeWithBackup(t, options) {
  const office = createOffice(t, options);
  office.bill(250_000);
  const { name } = await office.manager.run('manual');
  const inBackup = office.figures();
  // Kept outside the backup folder, like a file on a USB drive.
  const file = path.join(makeFolder(t, 'usb'), name);
  copyFileSync(office.fileOf(name), file);
  office.clock = at('2026-12-02');
  office.bill(400_000);
  office.spend();
  return { office, file, name, inBackup };
}

/** Destroys the middle of the file, but leaves newer records in the `-wal` file. */
function damageRecords(office) {
  office.close();
  const { databaseFile } = office.paths;
  const bytes = readFileSync(databaseFile);
  bytes.fill(0x55, 4096 * 3, bytes.length - 4096);
  writeFileSync(databaseFile, bytes);
  writeFileSync(`${databaseFile}-wal`, 'sample of records that were not in the main file yet');
  return { main: sha(databaseFile), wal: sha(`${databaseFile}-wal`) };
}

/** What the next start of the program would find. */
function readRecords(paths) {
  const db = openDatabase(paths.databaseFile);
  try {
    assert.deepEqual([checkStructure(db), checkReconciliation(db)], [[], []]);
    return keyFigures(db);
  } finally {
    db.close();
  }
}

/** What stays with this computer, whatever the backup says. */
function readKept(paths) {
  const db = openDatabase(paths.databaseFile);
  try {
    const entry = db.prepare("SELECT before_json, after_json FROM activity_logs WHERE action = 'system.restored' ORDER BY id DESC").get();
    return {
      numbers: Object.fromEntries(db.prepare('SELECT name, last_value FROM number_sequences').raw().all()),
      backup: JSON.parse(db.prepare("SELECT value_json FROM business_settings WHERE key = 'backup'").pluck().get()),
      before: entry && JSON.parse(entry.before_json),
      after: entry && JSON.parse(entry.after_json),
    };
  } finally {
    db.close();
  }
}

const restoreInto = (paths, file, options = {}) => restoreBackup({
  file, paths, appVersion: '1.0.0', now: () => at('2026-12-10'), operator: 'Kamala',
  logger: { info() {}, warn() {}, error() {} }, ...options,
});

describe('restoring (S-09)', () => {
  test('RS-01: the records are exactly those of the backup, and the previous ones can come back', async (t) => {
    const office = createOffice(t);
    const { hash, bytes } = office.addPicture(50_000);
    office.bill(250_000);
    const { name } = await office.manager.run('manual');
    const inBackup = office.figures();
    office.clock = at('2026-12-02');
    office.bill(400_000);
    office.spend();
    const lost = office.figures();

    const result = await office.restore(office.fileOf(name));
    office.reconcile();
    assert.deepEqual(business(office.figures()), business(inBackup));
    assert.deepEqual(business(result.figures.backup), business(result.figures.after));
    assert.deepEqual(result.figures.before, lost);
    assert.match(result.message, /^The records are now as they were on 1 Dec 2026, 10:00 AM\. Anything entered after that time is not in them\./);
    assert.deepEqual(office.db.prepare('SELECT bytes FROM assets WHERE hash = ?').get(hash).bytes, bytes, 'the logo is in the backup');
    assert.equal(office.db.prepare('SELECT name FROM customers').get().name, 'සමන් පෙරේරා');

    const entry = office.db.prepare('SELECT * FROM activity_logs ORDER BY id DESC').get();
    assert.deepEqual([entry.action, entry.operator, entry.summary], ['system.restored', 'Kamala', 'Restored the backup of 1 Dec 2026, 10:00 AM']);
    assert.equal(result.safetyKind, 'backup');
    assert.ok(office.backups().includes(result.safetyFile));
    const names = office.rows().map((row) => row.trigger_type);
    assert.deepEqual(names, ['manual', 'shutdown', 'pre_restore'], 'later backups are still in the list');

    // The way back: the safety copy is an ordinary backup.
    office.clock = at('2026-12-03');
    await office.restore(office.fileOf(result.safetyFile));
    office.reconcile();
    assert.deepEqual(business(office.figures()), business(lost));
    office.manager.start();
    assert.equal(office.manager.status().changesWaiting, true, 'the restored records get their own backup');
  });

  test('staff passwords, sign-in and the recovery code go back to the backup (SL-6)', async (t) => {
    const office = createOffice(t);
    const security = (state) => {
      office.db.prepare('UPDATE operators SET password_hash = ? WHERE name = ?').run(`hash-${state}`, 'Nimal');
      office.db.prepare(`INSERT INTO business_settings (key, value_json, updated_at, updated_by) VALUES ('security', ?, '2026-12-01T04:30:00.000Z', 'Nimal')
        ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json`)
        .run(JSON.stringify({ signInRequired: state === 'then', recoveryHash: `code-${state}` }));
    };
    const read = () => ({
      password: office.db.prepare("SELECT password_hash FROM operators WHERE name = 'Nimal'").get().password_hash,
      security: JSON.parse(office.db.prepare("SELECT value_json FROM business_settings WHERE key = 'security'").get().value_json),
    });
    security('then');
    office.bill(100_000);
    const { name } = await office.manager.run('manual');
    office.clock = at('2026-12-02');
    security('now');
    await office.restore(office.fileOf(name));
    assert.deepEqual(read(), { password: 'hash-then', security: { signInRequired: true, recoveryHash: 'code-then' } });
  });

  test('RS-07: a backup from a USB drive needs no network', async (t) => {
    const { office, file, inBackup } = await officeWithBackup(t, { work: jobs });
    t.mock.method(net.Socket.prototype, 'connect', () => { throw new Error('The network was used'); });
    await office.restore(file, { work: jobs });
    assert.deepEqual(business(office.figures()), business(inBackup));
  });

  test('into an empty data folder, as after a reinstallation', async (t) => {
    const { file, inBackup } = await officeWithBackup(t);
    const paths = pathsIn(makeDataFolder(t));
    const result = await restoreInto(paths, file);
    assert.deepEqual([result.safetyKind, result.safetyFile], ['none', null]);
    assert.deepEqual(business(readRecords(paths)), business(inBackup));
    assert.equal(readMarker(paths.markerFile).highestInvoice, 1);
  });

  test('damaged records are moved aside complete and never deleted', async (t) => {
    const { office, file, inBackup } = await officeWithBackup(t);
    const { paths } = office;
    const before = damageRecords(office);
    const result = await restoreInto(paths, file);
    assert.deepEqual(business(readRecords(paths)), business(inBackup));
    assert.equal(result.safetyKind, 'damaged_files');
    assert.equal(result.safetyFile, 'damaged-records-20261210-100000.db');
    assert.match(result.message, /The damaged files were kept in the backup folder on this computer/);
    assert.deepEqual({ main: sha(office.fileOf(result.safetyFile)), wal: sha(office.fileOf(`${result.safetyFile}-wal`)) }, before);
  });

  test('after a power cut, records that are only in the -wal file are in the safety copy', async (t) => {
    const { office, file } = await officeWithBackup(t);
    const paths = pathsIn(makeDataFolder(t));
    const lost = office.figures();
    // The files as a power cut leaves them: the program never closed the database.
    for (const suffix of ['', '-wal']) copyFileSync(office.paths.databaseFile + suffix, paths.databaseFile + suffix);
    assert.ok(readFileSync(`${paths.databaseFile}-wal`).length > 0);
    const result = await restoreInto(paths, file);
    assert.deepEqual(result.figures.before, lost);
    const { figures } = await inspectBackup(path.join(paths.backupsDir, result.safetyFile), { tempDir: paths.tempDir });
    assert.deepEqual(figures, lost);
    for (const suffix of ['-wal', '-shm']) assert.equal(existsSync(paths.databaseFile + suffix), false, 'no old companion stays beside the new file');
  });

  test('a safety copy that cannot be made stops the restore', async (t) => {
    const { office, file } = await officeWithBackup(t);
    office.close();
    const before = sha(office.paths.databaseFile);
    const work = { ...jobs, publish: async () => { throw Object.assign(new Error('full'), { code: 'ENOSPC', syscall: 'write' }); } };
    await assert.rejects(restoreInto(office.paths, file, { work }), (error) => {
      assert.equal(error.code, 'SAFETY_COPY_FAILED');
      assert.match(error.message, /not enough free space for a safety copy.*Nothing was changed\.$/);
      return true;
    });
    assert.equal(sha(office.paths.databaseFile), before);
  });

  test('records that are still open somewhere are not replaced', async (t) => {
    const { office, file } = await officeWithBackup(t, { work: jobs });
    const lost = office.figures();
    await assert.rejects(restoreInto(office.paths, file, { work: jobs }), { code: 'DATABASE_BUSY' });
    assert.deepEqual(office.figures(), lost);
    office.spend();
    office.reconcile();
  });

  test('a damaged, foreign or missing file changes nothing', async (t) => {
    const { office, file } = await officeWithBackup(t);
    office.close();
    const before = sha(office.paths.databaseFile);
    const files = readdirSync(office.paths.backupsDir);
    const bytes = readFileSync(file);
    const bad = path.join(path.dirname(file), 'bad.zip');
    for (const [content, code] of [
      [bytes.subarray(0, bytes.length / 2), 'BACKUP_DAMAGED'], ['Guest list', 'NOT_A_BACKUP'], [null, 'BACKUP_UNREADABLE'],
    ]) {
      rmSync(bad, { force: true });
      if (content !== null) writeFileSync(bad, content);
      await assert.rejects(restoreInto(office.paths, bad), (error) => {
        assert.equal(error.code, code);
        assert.equal(error.message.match(/Nothing was changed/g).length, 1, error.message);
        return true;
      });
    }
    assert.equal(sha(office.paths.databaseFile), before);
    assert.deepEqual(readdirSync(office.paths.backupsDir), files);
    assert.deepEqual(readdirSync(office.paths.tempDir), []);
  });
});

describe('RS-03: interruptions', () => {
  test('a failure at each step leaves the previous records in use', async (t) => {
    const { office, file } = await officeWithBackup(t);
    const { paths } = office;
    const lost = office.figures();
    office.close();
    for (const fatal of HEALTHY_STEPS) {
      const steps = [];
      await assert.rejects(restoreInto(paths, file, {
        onStep(step) {
          steps.push(step);
          if (step === fatal) throw Object.assign(new Error('simulated'), { code: 'EIO', syscall: 'write' });
        },
      }), (error) => {
        assert.equal(error.code, 'RESTORE_FAILED', fatal);
        const swapped = HEALTHY_STEPS.indexOf(fatal) >= HEALTHY_STEPS.indexOf('copy_previous');
        assert.match(error.message, swapped ? /Your previous records are in use\. They were checked, and nothing was lost\.$/ : /Nothing was changed\.$/);
        assert.doesNotMatch(error.message, /simulated/);
        return true;
      });
      assert.deepEqual(steps, HEALTHY_STEPS.slice(0, HEALTHY_STEPS.indexOf(fatal) + 1));
      assert.deepEqual(readRecords(paths), lost, fatal);
      assert.deepEqual(readdirSync(paths.tempDir), [], fatal);
    }
    await restoreInto(paths, file); // and nothing left behind stops the next attempt
  });

  test('restored records that fail their check are taken out again', async (t) => {
    const { office, file } = await officeWithBackup(t);
    const lost = office.figures();
    office.close();
    let calls = 0;
    const work = {
      ...jobs,
      checkInPlace(input) {
        calls += 1;
        if (calls === 1) {
          const bytes = readFileSync(input.databaseFile);
          bytes.fill(0x55, 4096 * 3, bytes.length - 4096);
          writeFileSync(input.databaseFile, bytes);
        }
        return jobs.checkInPlace(input);
      },
    };
    await assert.rejects(restoreInto(office.paths, file, { work }), /Your previous records are in use/);
    assert.equal(calls, 2, 'the previous records were opened and checked');
    assert.deepEqual(readRecords(office.paths), lost);
  });

  test('a failure at each step with damaged records puts the same files back', async (t) => {
    const { office, file } = await officeWithBackup(t);
    const { paths } = office;
    const before = damageRecords(office);
    const files = readdirSync(paths.backupsDir);
    for (const fatal of DAMAGED_STEPS) {
      await assert.rejects(restoreInto(paths, file, { onStep(step) { if (step === fatal) throw new Error('simulated'); } }),
        /The files that were there before were put back unchanged\.$/);
      assert.deepEqual({ main: sha(paths.databaseFile), wal: sha(`${paths.databaseFile}-wal`) }, before, fatal);
      assert.deepEqual(readdirSync(paths.backupsDir), files, fatal);
    }
  });

  async function killAt(folder, file, step, delayMs = null) {
    const child = fork(CHILD, ['restore', folder, file, step], { silent: true });
    const ended = new Promise((resolve) => { child.once('exit', resolve); });
    await new Promise((resolve) => { child.once('message', resolve); });
    if (delayMs !== null) {
      await wait(delayMs);
      child.kill('SIGKILL');
    }
    await ended;
  }

  test('the program is killed at each step: complete old or complete new records', async (t) => {
    const { office, file, inBackup } = await officeWithBackup(t);
    const { paths, folder } = office;
    const synced = makeFolder(t, 'synced');
    office.manager.setSyncedFolder(synced);
    const old = business(office.figures());
    office.close();
    const kept = readKept(paths);
    for (const step of HEALTHY_STEPS) {
      await killAt(folder, file, step);
      const isNew = HEALTHY_STEPS.indexOf(step) > HEALTHY_STEPS.indexOf('replace');
      assert.deepEqual(business(readRecords(paths)), isNew ? business(inBackup) : old, step);
      const now = readKept(paths);
      assert.deepEqual([now.numbers, now.backup.syncedFolder], [kept.numbers, synced], step);
      if (isNew) {
        const safety = readdirSync(paths.backupsDir).filter((name) => name.includes('pre_restore')).at(0);
        await restoreInto(paths, path.join(paths.backupsDir, safety)); // back to the old records for the next step
        assert.deepEqual(business(readRecords(paths)), old);
      }
    }
  });

  test('the program is killed at any moment: complete old or complete new records', async (t) => {
    const { office, file, inBackup } = await officeWithBackup(t);
    const { paths, folder } = office;
    const states = { old: JSON.stringify(business(office.figures())), new: JSON.stringify(business(inBackup)) };
    const found = { old: 0, new: 0 };
    office.close();
    for (let round = 0; round < 10; round += 1) {
      await killAt(folder, file, 'never', 150 + round * 110);
      const now = JSON.stringify(business(readRecords(paths)));
      const state = Object.keys(states).find((key) => states[key] === now);
      assert.ok(state, `round ${round}: a mixture of records`);
      found[state] += 1;
    }
    t.diagnostic(`old records after ${found.old} kills, new records after ${found.new}`);
  });

  test('killed while damaged records are moved: reported as missing, and the next restore works', async (t) => {
    for (const step of DAMAGED_STEPS) {
      const { office, file, inBackup } = await officeWithBackup(t);
      const { paths, folder } = office;
      const before = damageRecords(office);
      await killAt(folder, file, step);
      const finished = DAMAGED_STEPS.indexOf(step) > DAMAGED_STEPS.indexOf('replace');
      const untouched = step === 'set_aside';
      assert.equal(existsSync(paths.databaseFile), finished || untouched, step);
      if (finished) assert.deepEqual(business(readRecords(paths)), business(inBackup), step);
      else {
        await restoreInto(paths, file);
        assert.deepEqual(business(readRecords(paths)), business(inBackup), step);
      }
      const kept = readdirSync(paths.backupsDir).filter((name) => name.startsWith('damaged-')).map((name) => sha(path.join(paths.backupsDir, name)));
      for (const original of [before.main, before.wal]) assert.ok(kept.includes(original), `${step}: both damaged files were kept`);
    }
  });
});

describe('versions', () => {
  // The program's own migrations, and one more that a newer program would have.
  // tests/integration/migrations.test.js restores a real backup of version 1.
  const current = loadMigrations();
  const next = {
    version: current.length + 1, name: 'synthetic', checksum: 'synthetic',
    sql: "ALTER TABLE customers ADD COLUMN nickname TEXT NOT NULL DEFAULT ''; CREATE TABLE synthetic (id INTEGER PRIMARY KEY) STRICT;",
  };

  test('RS-04: an older backup is migrated, with the same totals', async (t) => {
    const { office, file, inBackup } = await officeWithBackup(t);
    office.close();
    const result = await restoreInto(office.paths, file, { migrations: [...current, next], appVersion: '2.0.0' });
    assert.deepEqual(result.migrations, [next.version]);
    const figures = readRecords(office.paths);
    assert.deepEqual(business(figures), business(inBackup));
    const db = openDatabase(office.paths.databaseFile);
    assert.equal(db.prepare('SELECT nickname FROM customers').get().nickname, '');
    db.close();
  });

  test('a migration that fails or changes a total leaves the previous records in use', async (t) => {
    const { office, file } = await officeWithBackup(t);
    const lost = office.figures();
    office.close();
    for (const sql of ['CREATE TABLE customers (id INTEGER)', 'DROP TRIGGER expenses_no_delete; DROP TRIGGER payments_no_delete; DELETE FROM payments;']) {
      await assert.rejects(restoreInto(office.paths, file, { migrations: [...current, { ...next, sql }] }), /Nothing was changed\.$/);
      assert.deepEqual(readRecords(office.paths), lost);
    }
  });

  test('RS-05: a newer backup is refused, and staff learn what it is', async (t) => {
    const newer = createOffice(t);
    newer.bill();
    migrate(newer.db, { now: () => newer.clock, appVersion: '2.0.0', migrations: [...current, next] });
    const file = newer.fileOf((await newer.manager.run('manual')).name);
    newer.close();

    const inspection = await inspectBackup(file, { tempDir: newer.paths.tempDir });
    assert.deepEqual([inspection.restorable, inspection.code, inspection.schemaVersion], [false, 'DATABASE_NEWER', next.version]);
    assert.equal(inspection.createdAt, '2026-12-01T04:30:00.000Z');
    assert.match(inspection.reason, /newer version of the program.*Nothing was changed/);

    const office = createOffice(t);
    office.spend();
    const lost = office.figures();
    office.close();
    const before = sha(office.paths.databaseFile);
    await assert.rejects(restoreInto(office.paths, file), { code: 'DATABASE_NEWER' });
    assert.equal(sha(office.paths.databaseFile), before);
    assert.deepEqual(readRecords(office.paths), lost);
    assert.deepEqual(office.backups(), []);
  });
});

describe('RS-06: invoice numbers are never given out twice (F-03)', () => {
  test('from the records that are replaced', async (t) => {
    const { office, file } = await officeWithBackup(t);
    assert.equal(office.bill(), 'INV-0003');
    rmSync(office.paths.markerFile);
    const result = await office.restore(file);
    assert.equal(result.invoiceSequence, 3);
    assert.equal(office.bill(), 'INV-0004');
    office.reconcile();
  });

  test('from the marker file, when the records are lost', async (t) => {
    const { office, file } = await officeWithBackup(t);
    office.bill();
    office.close();
    for (const suffix of ['', '-wal', '-shm']) rmSync(office.paths.databaseFile + suffix, { force: true });
    await restoreInto(office.paths, file);
    office.open();
    assert.equal(office.bill(), 'INV-0004');
  });

  test('from the backup, when it is ahead of this computer', async (t) => {
    const { office: first } = await officeWithBackup(t);
    const { name } = await first.manager.run('manual');
    const second = createOffice(t);
    await second.restore(first.fileOf(name));
    assert.equal(second.bill(), 'INV-0003');
    assert.equal(readMarker(second.paths.markerFile).highestInvoice, 3);
  });

  test('a marker file with nonsense is ignored', async (t) => {
    const { office, file } = await officeWithBackup(t);
    mkdirSync(office.paths.tempDir, { recursive: true });
    for (const content of ['{', '{"createdAt":"x","appVersion":"1","highestInvoice":1e15}', '[]', '']) {
      writeFileSync(office.paths.markerFile, content);
      assert.equal(readMarker(office.paths.markerFile), null);
    }
    const result = await office.restore(file);
    assert.equal(result.invoiceSequence, 2);
  });
});

describe('what this computer keeps', () => {
  /** Numbers for trips and bookings go on paper, also without further records in these tests. */
  const giveOut = (office, sequence, times) => office.context.write(() => {
    for (let count = 0; count < times; count += 1) office.context.nextNumber(sequence);
  });

  /** After the backup, the office chose a folder, changed another setting and gave out more numbers. */
  async function busyOffice(t) {
    const synced = makeFolder(t, 'synced');
    const { office, file } = await officeWithBackup(t);
    office.manager.setSyncedFolder(synced);
    office.services.settings.update('backup', { dailyTime: '20:30', keepDaily: 30 });
    giveOut(office, 'dispatch', 7);
    giveOut(office, 'return', 4);
    return { office, file, synced };
  }

  test('every number continues, and the folder in use stays, after a normal restore', async (t) => {
    const { office, file, synced } = await busyOffice(t);
    writeFileSync(path.join(office.paths.backupsDir, 'synced-folder.json'), JSON.stringify({ folder: 'D:\\Old folder' }));
    office.close();
    const { numbers } = readKept(office.paths);
    await restoreInto(office.paths, file);

    const kept = readKept(office.paths);
    assert.deepEqual(kept.numbers, numbers);
    assert.deepEqual([numbers.booking, numbers.dispatch, numbers.return, numbers.payment, numbers.expense], [2, 7, 4, 2, 1]);
    assert.equal(kept.backup.syncedFolder, synced, 'sound records are believed before the note');
    assert.deepEqual([kept.backup.dailyTime, kept.backup.keepDaily], ['17:00', 14], 'other settings come from the backup');
    assert.deepEqual(kept.before, {
      bookingSequence: 1, customerSequence: 1, dispatchSequence: 0, expenseSequence: 0, invoiceSequence: 1, paymentSequence: 1,
      returnSequence: 0, syncedFolder: '', databaseVersion: latestVersion(),
    });
    assert.deepEqual([kept.after.dispatchSequence, kept.after.invoiceSequence, kept.after.syncedFolder], [7, 2, synced]);

    office.open();
    office.bill();
    assert.equal(office.db.prepare('SELECT ref FROM bookings ORDER BY id DESC').get().ref, 'BK-0003');
    await office.manager.run('manual');
    assert.equal(office.manager.status().attention, null, 'copies go on into the same folder');
    office.reconcile();
  });

  test('damaged records that can partly be read still give their numbers and folder', async (t) => {
    const { office, file, synced } = await busyOffice(t);
    const { databaseFile, markerFile, backupsDir } = office.paths;
    const page = office.db.prepare("SELECT rootpage FROM sqlite_schema WHERE name = 'customers'").pluck().get();
    const size = office.db.pragma('page_size', { simple: true });
    office.close();
    const { numbers } = readKept(office.paths);
    const bytes = readFileSync(databaseFile);
    bytes.fill(0x55, (page - 1) * size, page * size);
    writeFileSync(databaseFile, bytes);
    rmSync(markerFile);
    rmSync(path.join(backupsDir, 'synced-folder.json'));

    const result = await restoreInto(office.paths, file);
    assert.equal(result.safetyKind, 'damaged_files');
    const kept = readKept(office.paths);
    assert.deepEqual([kept.numbers, kept.backup.syncedFolder, kept.after.syncedFolder], [numbers, synced, synced]);
  });

  test('records that cannot be read: the marker gives the invoice number and the note gives the folder', async (t) => {
    for (const lose of [damageRecords, (office) => { office.close(); rmSync(office.paths.databaseFile); }]) {
      const { office, file, synced } = await busyOffice(t);
      lose(office);
      await restoreInto(office.paths, file);
      const kept = readKept(office.paths);
      assert.equal(kept.numbers.invoice, 2);
      assert.equal(kept.numbers.booking, 1, 'nothing else on this computer knows it');
      assert.deepEqual([kept.backup.syncedFolder, kept.before.syncedFolder, kept.after.syncedFolder], [synced, '', synced]);
      assert.equal(kept.backup.dailyTime, '17:00');
    }
  });

  test('a new computer takes the numbers from the backup, but not the folder of the other computer (SM-2)', async (t) => {
    const { office: first } = await busyOffice(t);
    const { synced } = first.manager.status();
    const { name } = await first.manager.run('manual');
    const file = first.fileOf(name);
    const before = readdirSync(synced.folder).sort();
    const second = createOffice(t, { setUp: false }); // a restore during the first setup
    await second.restore(file);
    second.close();
    const kept = readKept(second.paths);
    assert.deepEqual([kept.numbers.dispatch, kept.numbers.booking, kept.backup.syncedFolder], [7, 2, '']);
    assert.deepEqual([kept.before.syncedFolder, kept.after.syncedFolder], [synced.folder, '']);
    second.open();
    assert.equal((await second.manager.run('manual')).ok, true);
    assert.equal(second.manager.status().attention.code, 'NO_SECOND_COPY', 'this computer asks for its own folder');
    assert.deepEqual(readdirSync(synced.folder).sort(), before, 'the copies of the other computer are left alone');
  });

  test('a number is never lowered, limits hold, and unknown sequences are left out', async (t) => {
    const { office: first } = await busyOffice(t);
    const { name } = await first.manager.run('manual');
    const second = createOffice(t);
    giveOut(second, 'return', 9);
    second.db.prepare("UPDATE number_sequences SET last_value = 5000000000 WHERE name = 'loss'").run();
    second.db.prepare("INSERT INTO number_sequences (name, prefix, padding, last_value) VALUES ('synthetic', 'X-', 4, 50)").run();
    second.manager.noteChange();
    await second.restore(first.fileOf(name));
    second.close();
    const { numbers } = readKept(second.paths);
    assert.deepEqual([numbers.dispatch, numbers.return, numbers.loss, 'synthetic' in numbers], [7, 9, 999_999_999, false]);
  });
});
