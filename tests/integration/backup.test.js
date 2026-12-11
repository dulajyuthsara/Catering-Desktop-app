import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { resolveDataFolder } from '../../src/main/app/paths.js';
import { openBackup, readManifest } from '../../src/main/backup/archive.js';
import { hasExpectedObjects } from '../../src/main/backup/checks.js';
import { publish, realDisk } from '../../src/main/backup/files.js';
import { backupBeforeMigration, createBackupCatalog, knownBackupFolders, readMarker } from '../../src/main/backup/index.js';
import { jobs } from '../../src/main/backup/jobs.js';
import { backupName, parseBackupName } from '../../src/main/backup/names.js';
import { selectExpired } from '../../src/main/backup/retention.js';
import { openZip, writeZip } from '../../src/main/backup/zip.js';
import { openReadOnly } from '../../src/main/database/connection.js';
import { checkReconciliation, checkStructure, keyFigures } from '../../src/main/database/integrity.js';
import { latestVersion, loadMigrations } from '../../src/main/database/migrator.js';
import { at, backupsIn, createOffice, makeDataFolder, makeFolder } from '../helpers/backup-office.js';

const CHILD = fileURLToPath(new URL('../helpers/backup-child.js', import.meta.url));
/** Words that would claim more than this program can know (S-08). */
const CLOUD_CLAIMS = /cloud|uploaded|synced to|online backup/i;

const unpack = (t, file) => openBackup({ file, target: path.join(makeFolder(t, 'unpack'), 'x.db') });
const diskError = (code) => Object.assign(new Error(code), { code, syscall: 'write' });

/** The real copy routine on a disk that fails in one place, for one folder. */
const failingPublish = (folder, broken) => ({
  ...jobs, publish: (input) => publish(input, input.folder === folder ? { ...realDisk, ...broken } : realDisk),
});

/** A file handle that accepts a part of the data and then fails. */
const failingWrites = (code) => ({
  async open(...args) {
    const handle = await realDisk.open(...args);
    let calls = 0;
    return {
      write(bytes, offset, length, position) {
        calls += 1;
        if (calls > 1) throw diskError(code);
        return handle.write(bytes, offset, Math.ceil(length / 2), position);
      },
      sync: () => handle.sync(),
      close: () => handle.close(),
    };
  },
});

describe('making a backup (S-05)', () => {
  test('a backup holds every record, its manifest and no customer details', async (t) => {
    const office = createOffice(t);
    office.bill();
    const result = await office.manager.run('manual');
    assert.equal(result.ok, true);
    assert.equal(result.name, 'lakshitha-backup-20261201-100000-manual.zip');
    const { manifest, records } = await unpack(t, office.fileOf(result.name));
    assert.deepEqual(manifest.figures, office.figures());
    assert.deepEqual(records.figures, office.figures());
    assert.equal(manifest.invoiceSequence, 1);
    assert.equal(manifest.businessDate, '2026-12-01');
    assert.doesNotMatch(JSON.stringify(manifest), /පෙරේරා|Sample/);
    const [row] = office.rows();
    assert.deepEqual([row.destination, row.status, row.trigger_type, row.sha256.length], ['local', 'success', 'manual', 64]);
    assert.deepEqual(readdirSync(office.paths.tempDir), [], 'no work files are left');
    assert.equal(office.manager.status().changesWaiting, false);
  });

  test('BK-01: a snapshot taken while records are written is one committed state', async (t) => {
    const office = createOffice(t);
    // Larger than several steps of the online backup, so writes really fall in between.
    office.addPicture(12_000_000);
    let writing = true;
    let written = 0;
    const writer = (async () => {
      while (writing) {
        office.spend();
        written += 1;
        await new Promise((resolve) => { setImmediate(resolve); });
      }
    })();
    const results = [];
    for (let round = 0; round < 3; round += 1) {
      const before = written;
      const result = await office.manager.run('change');
      results.push({ before, after: written, file: office.fileOf(result.name) });
      office.clock = new Date(office.clock.getTime() + 1000);
    }
    writing = false;
    await writer;
    for (const { before, after, file } of results) {
      const target = path.join(makeFolder(t, 'unpack'), 'x.db');
      const { records } = await openBackup({ file, target });
      const { counts, expensesCents } = records.figures;
      assert.ok(after > before + 5, `only ${after - before} writes during the backup`);
      assert.ok(counts.expenses >= before && counts.expenses <= after, `${before} <= ${counts.expenses} <= ${after}`);
      assert.equal(expensesCents, counts.expenses * 10_000);
      const db = openReadOnly(target);
      const { last, entries } = db.prepare(`SELECT (SELECT last_value FROM number_sequences WHERE name = 'expense') AS last,
        (SELECT COUNT(*) FROM activity_logs WHERE action = 'expense.recorded') AS entries`).get();
      db.close();
      assert.deepEqual([last, entries], [counts.expenses, counts.expenses], 'each change is complete or absent');
    }
    assert.equal(office.manager.status().changesWaiting, true, 'changes during the last snapshot still need a backup');
  });

  test('Windows itself can open the archive, and the database in it is usable', { skip: process.platform !== 'win32' }, async (t) => {
    const office = createOffice(t);
    office.bill();
    const { name } = await office.manager.run('manual');
    const folder = makeFolder(t, 'explorer');
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Expand-Archive -LiteralPath $env:BACKUP_FILE -DestinationPath $env:BACKUP_TARGET'],
    { env: { ...process.env, BACKUP_FILE: office.fileOf(name), BACKUP_TARGET: folder } });
    assert.deepEqual(readdirSync(folder).sort(), ['business.db', 'manifest.json']);
    const db = openReadOnly(path.join(folder, 'business.db'));
    assert.deepEqual([checkStructure(db), checkReconciliation(db)], [[], []]);
    assert.deepEqual(keyFigures(db), JSON.parse(readFileSync(path.join(folder, 'manifest.json'), 'utf8')).figures);
    db.close();
  });

  test('two calls at the same time share one run', async (t) => {
    const office = createOffice(t);
    office.spend();
    const [first, second, third] = await Promise.all([office.manager.run('manual'), office.manager.run('manual'), office.manager.run('daily')]);
    assert.equal(first.name, second.name);
    assert.equal(first.name, third.name);
    assert.equal(office.backups().length, 1);
  });

  test('a person who asks during a run gets a new backup only if something changed since', async (t) => {
    const office = createOffice(t);
    office.spend();
    const first = office.manager.run('change');
    await wait(50);
    office.spend();
    const [automatic, manual, another] = await Promise.all([first, office.manager.run('manual'), office.manager.run('manual')]);
    assert.notEqual(manual.name, automatic.name);
    assert.equal(another.name, manual.name);
    assert.equal(office.backups().length, 2);
    assert.equal((await unpack(t, office.fileOf(manual.name))).manifest.figures.counts.expenses, 2);
  });

  test('totals that do not agree give a warning, and the backup is kept', async (t) => {
    const office = createOffice(t);
    office.bill();
    office.db.prepare('UPDATE bookings SET rental_total_cents = transport_charge_cents, transport_charge_cents = 0').run();
    const result = await office.manager.run('manual');
    assert.equal(result.ok, true);
    assert.match(result.message, /totals in the records do not agree.*Contact TriVista Labs/);
    const inspection = await office.manager.inspect(office.fileOf(result.name));
    assert.deepEqual([inspection.restorable, inspection.warnings.length], [true, 1]);
  });

  test('a damaged snapshot is never published', async (t) => {
    const office = createOffice(t, {
      work: {
        ...jobs,
        packSnapshot(input) {
          const bytes = readFileSync(input.snapshot);
          bytes.fill(0x55, 8192, bytes.length - 4096);
          writeFileSync(input.snapshot, bytes);
          return jobs.packSnapshot(input);
        },
      },
    });
    office.spend();
    const result = await office.manager.run('manual');
    assert.equal(result.ok, false);
    assert.match(result.message, /did not pass its safety check, so it was not kept.*There is no good backup yet/);
    assert.deepEqual(office.backups(), []);
    assert.equal(office.rows()[0].error_code, 'BACKUP_CHECK_FAILED');
    assert.equal(office.manager.status().attention.code, 'LAST_BACKUP_FAILED');
  });
});

describe('schedule (Q28)', () => {
  const quick = { work: jobs };
  const triggers = (office) => office.rows().map((row) => row.trigger_type);

  test('BK-02: one change, then quiet: one backup within the quiet period', async (t) => {
    const office = createOffice(t, quick);
    office.manager.start();
    await office.pass(10);
    const afterSetup = office.backups().length;
    office.spend();
    await office.pass(1.5);
    assert.equal(office.backups().length, afterSetup, 'it waits while staff may still be typing');
    await office.pass(1);
    assert.equal(office.backups().length, afterSetup + 1);
    await office.pass(60);
    assert.equal(office.backups().length, afterSetup + 1, 'no duplicates when nothing changed');
  });

  test('BK-03: changes every minute for 30 minutes still give a backup every 15 minutes', async (t) => {
    const office = createOffice(t, quick);
    office.manager.start();
    await office.pass(5);
    const before = office.rows().length;
    for (let minute = 0; minute < 32; minute += 1) {
      office.spend();
      await office.pass(1);
    }
    const times = office.rows().slice(before).map((row) => Date.parse(row.finished_at));
    assert.equal(times.length, 2);
    assert.ok(times[1] - times[0] <= 16 * 60_000);
  });

  test('a daily backup at the chosen time, only if something is waiting', async (t) => {
    const office = createOffice(t, { ...quick, time: '16:30' });
    office.manager.start();
    await office.pass(29);
    const before = office.rows().length;
    office.spend();
    await office.pass(1);
    assert.deepEqual(triggers(office).slice(before), ['daily']);
    await office.pass(24 * 60);
    assert.equal(office.rows().length, before + 1, 'a quiet day needs no backup');
  });

  test('BK-04: the computer was off at the daily time', async (t) => {
    const office = createOffice(t, { ...quick, time: '16:50' });
    await office.manager.run('manual');
    office.clock = at('2026-12-01', '16:55');
    office.spend();
    office.close(); // a power cut: no shutdown backup
    office.clock = at('2026-12-02', '08:00');
    office.open();
    office.manager.start();
    await office.tick();
    assert.deepEqual(triggers(office), ['manual', 'startup']);
    assert.equal(office.manager.status().changesWaiting, false);
  });

  test('after a crash the waiting changes are found, and after a normal end there are none', async (t) => {
    const office = createOffice(t, quick);
    await office.manager.run('manual');
    office.clock = at('2026-12-01', '10:05');
    office.close();
    office.open();
    office.manager.start();
    assert.equal(office.manager.status().changesWaiting, false, 'asking for a backup is not a reason for another one');
    office.spend();
    office.close();
    office.open();
    office.manager.start();
    assert.equal(office.manager.status().changesWaiting, true);
    await office.manager.stop();
    assert.deepEqual(triggers(office), ['manual', 'shutdown']);
    office.close();
    office.open();
    await office.manager.stop();
    assert.equal(office.backups().length, 2);
  });

  test('hours of sleep, and a clock that is set back, do not stop the schedule', async (t) => {
    const office = createOffice(t, quick);
    office.manager.start();
    await office.pass(5);
    office.spend();
    const before = office.rows().length;
    office.clock = at('2026-12-01', '14:00'); // the timer did not run meanwhile
    await office.tick();
    assert.equal(office.rows().length, before + 1);
    office.spend();
    office.clock = at('2026-11-20', '09:00');
    await office.tick();
    assert.equal(office.rows().length, before + 2);
    assert.equal(office.manager.status().changesWaiting, false);
  });

  test('a failing disk is tried again after a pause, not every 30 seconds', async (t) => {
    const broken = { freeBytes: async () => 0 };
    const office = createOffice(t, { work: { ...jobs, publish: (input) => publish(input, { ...realDisk, ...broken }) } });
    office.manager.start();
    office.spend();
    await office.pass(14);
    assert.deepEqual(office.rows().map((row) => row.error_code), ['DISK_FULL']);
    delete broken.freeBytes;
    await office.pass(5);
    assert.deepEqual(office.rows().map((row) => row.status), ['failed', 'success']);
  });

  test('an old backup becomes a warning by itself', async (t) => {
    const office = createOffice(t, quick);
    await office.manager.run('manual');
    office.clock = at('2026-12-03', '09:00');
    assert.notEqual(office.manager.status().attention.code, 'BACKUP_OLD', 'nothing changed, so nothing is missing');
    office.spend();
    const { attention } = office.manager.status();
    assert.deepEqual([attention.level, attention.code], ['danger', 'BACKUP_OLD']);
    assert.match(attention.message, /1 Dec 2026, 10:00 AM/);
  });
});

describe('destinations are independent', () => {
  function officeWithFolder(t, options) {
    const synced = path.join(makeFolder(t, 'synced'), 'My copies');
    mkdirSync(synced);
    const office = createOffice(t, options);
    office.manager.setSyncedFolder(synced);
    return { office, synced };
  }

  test('both folders get the same verified file', async (t) => {
    const { office, synced } = officeWithFolder(t);
    const result = await office.manager.run('manual');
    assert.deepEqual(result.destinations.map(({ destination, ok }) => [destination, ok]), [['local', true], ['synced_folder', true]]);
    assert.deepEqual(readFileSync(path.join(synced, result.name)), readFileSync(office.fileOf(result.name)));
    assert.equal(result.message, 'Saved on this computer and checked. Copied to the backup folder and checked.');
    const status = office.manager.status();
    assert.equal(status.attention, null);
    assert.equal(status.synced.folder, synced);
    assert.deepEqual(readdirSync(synced), [result.name], 'the folder check leaves nothing behind');
  });

  test('a folder that disappears is reported, tried again and filled when it is back', async (t) => {
    const { office, synced } = officeWithFolder(t, { work: jobs });
    office.manager.start();
    renameSync(synced, `${synced} away`);
    office.spend();
    await office.pass(3);
    const status = office.manager.status();
    assert.equal(status.local.failing, false);
    assert.equal(status.attention.code, 'COPY_FAILED');
    assert.match(status.attention.message, /backup folder cannot be found.*The backup on this computer is safe/);
    await office.pass(60);
    assert.equal(office.rows().length, 2, 'the same failure is not written down again and again');
    assert.equal(existsSync(synced), false, 'a missing folder is never created');
    renameSync(`${synced} away`, synced);
    await office.pass(16);
    assert.deepEqual(backupsIn(synced), office.backups());
    assert.equal(office.manager.status().attention, null);
    await unpack(t, path.join(synced, backupsIn(synced)[0]));
  });

  const failures = [
    ['full before it starts', { freeBytes: async () => 1000 }, 'DISK_FULL', /not enough free space for the backup folder/],
    ['full in the middle', failingWrites('ENOSPC'), 'DISK_FULL', /not enough free space for the backup folder/],
    ['read-only', { open: async () => { throw diskError('EPERM'); } }, 'FOLDER_READ_ONLY', /not allowed to write in the backup folder/],
    ['unplugged in the middle', failingWrites('ENXIO'), 'FOLDER_MISSING', /backup folder cannot be found/],
    ['broken with an unknown error', failingWrites('EIO'), 'BACKUP_FAILED', /could not be saved in the backup folder/],
    ['returning other bytes', { hash: async () => 'f'.repeat(64) }, 'COPY_MISMATCH', /did not match the backup, so it was removed/],
    ['refusing the final name', { rename: async () => { throw diskError('EIO'); } }, 'BACKUP_FAILED', /could not be saved/],
  ];
  for (const [title, broken, code, message] of failures) {
    test(`a drive that is ${title}`, async (t) => {
      const synced = makeFolder(t, 'synced');
      writeFileSync(path.join(synced, 'family photo.jpg'), 'x');
      const office = createOffice(t, { work: failingPublish(synced, broken) });
      office.manager.setSyncedFolder(synced);
      office.spend();
      const result = await office.manager.run('manual');
      assert.equal(result.ok, true, 'the local backup does not depend on the other drive');
      assert.match(result.message, message);
      assert.match(result.message, /^Saved on this computer and checked\..*The backup on this computer is safe\.$/);
      assert.doesNotMatch(result.message, CLOUD_CLAIMS);
      assert.deepEqual(office.rows().map((row) => [row.destination, row.status, row.error_code]),
        [['local', 'success', ''], ['synced_folder', 'failed', code]]);
      assert.deepEqual(readdirSync(synced), ['family photo.jpg'], 'no half-written file is left');
      await unpack(t, office.fileOf(result.name));
      office.spend(); // business work goes on
    });
  }

  test('a full computer does not stop the copy to another drive, and is not called a success', async (t) => {
    const synced = makeFolder(t, 'synced');
    const folder = makeDataFolder(t);
    const office = createOffice(t, { folder, work: failingPublish(path.join(folder, 'backups'), { freeBytes: async () => 0 }) });
    office.manager.setSyncedFolder(synced);
    const result = await office.manager.run('manual');
    assert.equal(result.ok, false);
    assert.equal(result.message,
      'There is not enough free space for the backup folder on this computer, so the backup was not saved there. Free some space. Copied to the backup folder and checked.');
    assert.equal(backupsIn(synced).length, 1);
    assert.equal(office.manager.status().changesWaiting, true, 'it is tried again');
  });

  test('a copy for a USB drive', async (t) => {
    const office = createOffice(t);
    const drive = makeFolder(t, 'usb');
    office.spend();
    const result = await office.manager.copyTo(drive);
    assert.match(result.message, /Copied to the folder you chose and checked/);
    assert.deepEqual(backupsIn(drive), [result.name]);
    await unpack(t, path.join(drive, result.name));
    assert.equal(office.rows().at(-1).destination, 'chosen_folder');
    assert.equal(office.manager.status().changesWaiting, false);
    assert.equal(office.db.prepare('SELECT summary FROM activity_logs ORDER BY id DESC').get().summary, 'Asked for a backup copy in another folder');
  });

  test('BK-05: killed during a copy, again and again: every file with a backup name is complete', async (t) => {
    const synced = makeFolder(t, 'synced');
    const office = createOffice(t);
    office.manager.setSyncedFolder(synced);
    office.addPicture(6_000_000);
    // How long one backup takes on this computer, so the kills land inside backups on a slow computer too.
    const started = Date.now();
    assert.equal((await office.manager.run('manual')).ok, true);
    const one = Math.max(Date.now() - started, 200);
    const { folder, paths } = office;
    office.close();
    for (let round = 0; round < 8; round += 1) {
      const child = fork(CHILD, ['backup', folder], { silent: true });
      const ended = new Promise((resolve) => { child.once('exit', resolve); });
      await new Promise((resolve) => { child.once('message', resolve); });
      await wait(Math.round(one * (0.3 + round * 0.35)));
      child.kill('SIGKILL');
      await ended;
    }
    let checked = 0;
    for (const place of [paths.backupsDir, synced]) {
      for (const name of backupsIn(place)) {
        assert.ok(parseBackupName(name), name);
        await unpack(t, path.join(place, name));
        checked += 1;
      }
    }
    // The measured backup is in both places; the killed program must have finished at least one more.
    assert.ok(checked >= 3, `${checked - 2} backups were finished by the killed program`);
    t.diagnostic(`${checked} finished backups checked after 8 kills (one backup took ${one} ms)`);
    office.open();
    office.reconcile();
  });

  test('BK-05: killed at each moment of a copy: the earlier copy stays, and no new name appears', async (t) => {
    const synced = makeFolder(t, 'synced');
    const office = createOffice(t);
    office.manager.setSyncedFolder(synced);
    office.addPicture(3_000_000);
    const { name } = await office.manager.run('manual');
    office.close();
    for (const moment of ['write', 'flush', 'read back', 'rename']) {
      const child = fork(CHILD, ['copy', office.folder, synced, moment], { silent: true });
      const [code, signal] = await new Promise((resolve) => { child.once('exit', (...end) => resolve(end)); });
      assert.ok(signal === 'SIGKILL' || code === 1, `${moment}: ended with ${code} ${signal}`);
      assert.deepEqual(backupsIn(synced), [name], moment);
      assert.equal(readdirSync(synced).filter((file) => file.endsWith('.partial')).length, 1, `${moment}: the kill hit the copy`);
      for (const file of readdirSync(synced)) if (file.endsWith('.partial')) rmSync(path.join(synced, file));
    }
    await unpack(t, path.join(synced, name));
    office.open();
    office.reconcile();
  });

  test('S-08: no message claims that a file reached the internet', () => {
    for (const file of readdirSync(new URL('../../src/main/backup/', import.meta.url))) {
      const code = readFileSync(new URL(`../../src/main/backup/${file}`, import.meta.url), 'utf8')
        .split('\n').filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line)).map((line) => line.replace(/\/\/ .*$/, '')).join('\n');
      assert.doesNotMatch(code, CLOUD_CLAIMS, file);
    }
  });
});

describe('folders and data location (S-06)', () => {
  test('BK-09: live records in a synced folder are refused', (t) => {
    const folder = path.join(makeFolder(t, 'paths'), 'OneDrive', 'Records');
    assert.throws(() => resolveDataFolder({ argv: [`--data-dir=${folder}`] }), { code: 'DATA_FOLDER_SYNCED' });
  });

  test('only a writable folder outside the records can be chosen', (t) => {
    const office = createOffice(t);
    const { manager, paths, folder } = office;
    assert.equal(manager.checkFolder(makeFolder(t, 'ok')).ok, true);
    for (const wrong of [folder, paths.backupsDir, folder.toUpperCase(), path.dirname(folder), paths.databaseFile, path.join(folder, '..', 'missing')]) {
      const { ok, message } = manager.checkFolder(wrong);
      assert.equal(ok, false, wrong);
      assert.match(message, /[Cc]hoose another folder/);
    }
    assert.throws(() => manager.setSyncedFolder(paths.backupsDir), { code: 'FOLDER_UNUSABLE' });
    assert.equal(office.services.settings.section('backup').syncedFolder, '');
  });

  test('the recovery list finds both folders without a database', async (t) => {
    const synced = makeFolder(t, 'synced');
    const office = createOffice(t);
    office.manager.setSyncedFolder(synced);
    const { name } = await office.manager.run('manual');
    office.close();
    rmSync(office.paths.databaseFile);
    writeFileSync(path.join(synced, 'holiday.zip'), 'x');
    const catalog = createBackupCatalog({ folders: knownBackupFolders(office.paths), tempDir: office.paths.tempDir, logger: office.logger });
    const list = await catalog.list();
    assert.deepEqual(list.map((entry) => [entry.name, entry.location, entry.trigger]), [[name, 'local', 'manual'], [name, 'synced_folder', 'manual']]);
    assert.deepEqual((await catalog.list()).map(({ token }) => token), list.map(({ token }) => token));
    assert.equal((await catalog.inspect(list[1].token)).restorable, true);
    rmSync(synced, { recursive: true });
    assert.equal((await catalog.list()).length, 1, 'a missing drive does not hide the others');
    assert.throws(() => catalog.resolve('made-up-token'), { code: 'NOT_FOUND' });
  });
});

describe('damaged and foreign files', () => {
  async function sample(t) {
    const office = createOffice(t, { work: jobs });
    office.bill();
    const { name } = await office.manager.run('manual');
    const bytes = readFileSync(office.fileOf(name));
    const folder = makeFolder(t, 'sample');
    let count = 0;
    const inspect = async (content, title) => {
      count += 1;
      const file = path.join(folder, `${count}.zip`);
      writeFileSync(file, content);
      const result = await office.manager.inspect(file);
      assert.equal(result.restorable, false, title);
      assert.match(result.reason, /Nothing was changed/, title);
      return result.code;
    };
    return { office, bytes, inspect, folder };
  }

  test('BK-06: one changed byte anywhere is found', async (t) => {
    const { bytes, inspect } = await sample(t);
    const directory = bytes.length - 22 - (46 + 11) - (46 + 13);
    const positions = new Set([...Array(41).keys()]);
    for (let position = directory; position < bytes.length; position += 1) positions.add(position);
    for (let position = 41; position < directory; position += Math.ceil(directory / 150)) positions.add(position);
    for (let position = directory - 700; position < directory; position += 13) positions.add(position);
    for (const position of positions) {
      const changed = Buffer.from(bytes);
      changed[position] ^= 0xff;
      assert.match(await inspect(changed, `byte ${position}`), /^(BACKUP_DAMAGED|NOT_A_BACKUP)$/);
    }
    t.diagnostic(`${positions.size} positions changed, all refused`);
  });

  test('cut-off, extended, empty and foreign files', async (t) => {
    const { bytes, inspect, office, folder } = await sample(t);
    for (const length of [100, Math.floor(bytes.length / 2), bytes.length - 1]) {
      assert.equal(await inspect(bytes.subarray(0, length), `cut to ${length}`), 'BACKUP_DAMAGED');
    }
    assert.equal(await inspect(Buffer.concat([bytes, Buffer.from('x')]), 'extended'), 'BACKUP_DAMAGED');
    assert.equal(await inspect(Buffer.alloc(0), 'empty'), 'NOT_A_BACKUP');
    assert.equal(await inspect(Buffer.from('Guest list\n'.repeat(500)), 'text'), 'NOT_A_BACKUP');
    assert.equal(await inspect(readFileSync(office.paths.databaseFile), 'raw database'), 'NOT_A_BACKUP');
    const missing = await office.manager.inspect(path.join(folder, 'gone.zip'));
    assert.deepEqual([missing.restorable, missing.code], [false, 'BACKUP_UNREADABLE']);
  });

  test('archives built to do harm', async (t) => {
    const { bytes, inspect, folder } = await sample(t);
    const build = async (title, entries) => {
      const file = path.join(folder, `${title}.zip`);
      await writeZip(file, entries, { stamp: '20261201-100000' });
      return readFileSync(file);
    };
    const manifest = { name: 'manifest.json', bytes: Buffer.from('{}') };
    const database = { name: 'business.db', bytes: Buffer.alloc(5000, 1) };
    assert.equal(await inspect(await build('path', [{ ...database, name: '../../evil.db' }, manifest]), 'path'), 'NOT_A_BACKUP');
    assert.equal(await inspect(await build('extra', [database, manifest, { ...manifest, name: 'run.exe' }]), 'extra entry'), 'BACKUP_DAMAGED');
    assert.equal(await inspect(await build('twice', [database, database]), 'twice'), 'BACKUP_DAMAGED');
    assert.equal(await inspect(await build('order', [manifest, database]), 'order'), 'NOT_A_BACKUP');
    assert.equal(await inspect(await build('format', [database, manifest]), 'other format'), 'NOT_A_BACKUP');
    assert.equal(await inspect(await build('huge', [database, { name: 'manifest.json', bytes: Buffer.alloc(70_000, 32) }]), 'huge manifest'), 'BACKUP_DAMAGED');

    // SL-2: the size in the archive must be the size in the manifest before anything is written.
    writeFileSync(path.join(folder, 'real.zip'), bytes);
    const real = await readManifest({ file: path.join(folder, 'real.zip') });
    const longer = path.join(folder, 'longer.zip');
    await writeZip(longer, [
      { name: 'business.db', bytes: Buffer.alloc(real.database.sizeBytes + 4096, 1) },
      { name: 'manifest.json', bytes: Buffer.from(JSON.stringify(real)) },
    ], { stamp: '20261201-100000' });
    const target = path.join(folder, 'never-written.db');
    await assert.rejects(openBackup({ file: longer, target }), { code: 'BACKUP_DAMAGED' });
    assert.equal(existsSync(target), false, 'nothing was unpacked');

    // ZIP64 announces its sizes as 0xFFFFFFFF.
    const directory = bytes.length - 22 - (46 + 11) - (46 + 13);
    const zip64 = Buffer.from(bytes);
    zip64.writeUInt32LE(0xffffffff, 22);
    zip64.writeUInt32LE(0xffffffff, directory + 24);
    assert.equal(await inspect(zip64, 'zip64'), 'BACKUP_DAMAGED');
  });

  test('content longer than announced stops at the announced size', async (t) => {
    const file = path.join(makeFolder(t, 'bomb'), 'bomb.zip');
    await writeZip(file, [{ name: 'a', bytes: Buffer.alloc(50_000_000) }], { stamp: '20261201-100000' });
    const bytes = readFileSync(file);
    const directory = bytes.length - 22 - 47;
    bytes.writeUInt32LE(1000, 22);
    bytes.writeUInt32LE(1000, directory + 24);
    writeFileSync(file, bytes);
    const zip = await openZip(file, { a: 1000 });
    let received = 0;
    await assert.rejects(zip.stream('a', (chunk) => { received += chunk.length; }), { code: 'BACKUP_DAMAGED' });
    await zip.close();
    assert.ok(received <= 1000);
  });

  /** The same table without one of its rules. The name and its indexes stay the same. */
  const withoutCheck = (db) => {
    const original = db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'operators'").pluck().get();
    const weaker = original.replace(" CHECK (name <> '')", '');
    assert.notEqual(weaker, original);
    db.exec(`ALTER TABLE operators RENAME TO old_operators; ${weaker}; INSERT INTO operators SELECT * FROM old_operators; DROP TABLE old_operators;`);
  };

  for (const [title, change] of [
    ['an added trigger', "CREATE TRIGGER hidden AFTER INSERT ON customers BEGIN UPDATE customers SET notes = 'x'; END"],
    ['a view in place of a table', 'DROP TABLE notification_log; CREATE VIEW notification_log AS SELECT 1 AS key, 2 AS created_at'],
    ['a gap in its versions', "INSERT INTO schema_migrations VALUES (7, 'x', 'x', 'x', 'x')"],
    ['a trigger of the same name that does something else',
      'DROP TRIGGER payments_no_delete; CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments BEGIN SELECT 1; END'],
    ['a view of the same name that answers something else',
      'DROP VIEW v_booking_balances; CREATE VIEW v_booking_balances AS SELECT id AS booking_id, 0 AS outstanding_cents FROM bookings'],
    ['a table without one of its checks', withoutCheck],
  ]) {
    test(`a sound database with ${title} is refused`, async (t) => {
      const { office } = await sample(t);
      if (typeof change === 'function') change(office.db);
      else office.db.exec(change);
      const { name } = await office.manager.run('manual');
      const inspection = await office.manager.inspect(office.fileOf(name));
      assert.deepEqual([inspection.restorable, inspection.code], [false, 'BACKUP_DAMAGED']);
    });
  }
});

describe('the structure of a chosen file (SM-1)', () => {
  test('every object is compared word for word, and only engine statistics are left out', (t) => {
    const office = createOffice(t);
    const migrations = loadMigrations();
    assert.equal(hasExpectedObjects(office.db, migrations, latestVersion()), true);
    office.db.exec('ANALYZE');
    assert.ok(office.db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'sqlite_stat1'").get(), 'statistics were made');
    assert.equal(hasExpectedObjects(office.db, migrations, latestVersion()), true, 'statistics are not part of the structure');
    // SQLite refuses to make an object named sqlite_x, so a crafted file is imitated here.
    const planted = { type: 'trigger', name: 'sqlite_x', tbl_name: 'payments', sql: 'CREATE TRIGGER sqlite_x AFTER INSERT ON payments BEGIN SELECT 1; END' };
    const crafted = new Proxy(office.db, {
      get: (target, key) => (key === 'prepare'
        ? (sql) => {
          const statement = target.prepare(sql);
          return sql.includes('sqlite_schema') ? { all: () => [...statement.all(), planted] } : statement;
        }
        : Reflect.get(target, key)),
    });
    assert.equal(hasExpectedObjects(crafted, migrations, latestVersion()), false);
    assert.equal(hasExpectedObjects(office.db, migrations, 0), false, 'the structure belongs to the version in the manifest');
  });

  test('only the engine\'s own statistics tables are left out, not other objects under their names (P8-R2 M-1)', (t) => {
    const office = createOffice(t);
    const migrations = loadMigrations();
    const plant = (row) => new Proxy(office.db, {
      get: (target, key) => (key === 'prepare'
        ? (sql) => {
          const statement = target.prepare(sql);
          return sql.includes('sqlite_schema') ? { all: () => [...statement.all(), row] } : statement;
        }
        : Reflect.get(target, key)),
    });
    const trigger = { type: 'trigger', name: 'sqlite_stat1', tbl_name: 'payments', sql: 'CREATE TRIGGER sqlite_stat1 AFTER INSERT ON payments BEGIN SELECT 1; END' };
    const view = { type: 'view', name: 'sqlite_stat4', tbl_name: 'sqlite_stat4', sql: 'CREATE VIEW sqlite_stat4 AS SELECT 1' };
    const table = { type: 'table', name: 'sqlite_stat1', tbl_name: 'sqlite_stat1', sql: 'CREATE TABLE sqlite_stat1(tbl,idx,stat,extra)' };
    for (const row of [trigger, view, table]) assert.equal(hasExpectedObjects(plant(row), migrations, latestVersion()), false, `${row.type} ${row.name}`);
    const engine = { type: 'table', name: 'sqlite_stat1', tbl_name: 'sqlite_stat1', sql: 'CREATE TABLE sqlite_stat1(tbl,idx,stat)' };
    assert.equal(hasExpectedObjects(plant(engine), migrations, latestVersion()), true);
  });

  test('the text of the migration list is fixed, because every backup is compared with it (P8-R2 M-2)', (t) => {
    const office = createOffice(t);
    const { sql } = office.db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'schema_migrations'").get();
    // Changing this text, even one space, makes every older backup unrestorable. Teach the check the old text first.
    assert.equal(sql, 'CREATE TABLE schema_migrations (\n        version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL,'
      + '\n        applied_at TEXT NOT NULL, app_version TEXT NOT NULL) STRICT');
  });
});

describe('retention (PC-17)', () => {
  const rules = { keepRecent: 10, keepDaily: 14, keepWeekly: 8, keepMonthly: 12 };

  test('a year of backups: recent, daily, weekly and monthly ones stay', () => {
    let kept = [];
    let now;
    for (let day = 0; day < 400; day += 1) {
      for (const hour of [9, 11, 13, 15, 17]) {
        now = new Date(Date.UTC(2026, 0, 1 + day, hour - 6, 30));
        const name = backupName(now, hour === 17 ? 'daily' : 'change');
        kept.push(name);
        const expired = selectExpired(kept, { now, justMade: name, ...rules });
        kept = kept.filter((other) => !expired.includes(other));
        assert.ok(kept.includes(name));
      }
    }
    const days = [...new Set(kept.map((name) => parseBackupName(name).businessDate))];
    assert.ok(kept.length <= 10 + 14 + 8 + 12, `${kept.length} files`);
    assert.equal(new Set(days.map((day) => day.slice(0, 7))).size, 12, 'one for each of 12 months');
    assert.deepEqual([days.at(-1), days.at(-14)], ['2027-02-04', '2027-01-22'], '14 days in a row');
    assert.deepEqual(kept.filter((name) => name.includes('-202606')), ['lakshitha-backup-20260630-170000-daily.zip'], 'the last one of the month');
  });

  test('safety copies stay 30 days, and foreign or future files are never chosen', () => {
    const now = at('2026-12-31');
    const young = backupName(at('2026-12-05'), 'pre_restore');
    const old = backupName(at('2026-11-20'), 'pre_migration');
    const future = backupName(at('2031-01-01'), 'change');
    const regular = [...Array(30).keys()].map((minute) => backupName(at('2026-12-30', `10:${String(minute + 10)}`), 'change'));
    const foreign = ['holiday.zip', 'lakshitha-backup-20260101-100000-manual.zip.bak', 'my lakshitha-backup-20260101-100000-manual.zip',
      'lakshitha-backup-20260231-100000-manual.zip', 'lakshitha-backup-20260101-100000-other.zip'];
    const expired = selectExpired([...foreign, future, young, old, ...regular], { now, justMade: regular.at(-1), ...rules });
    assert.ok(expired.includes(old));
    assert.equal(expired.length, 1 + 20);
    assert.deepEqual(expired.filter((name) => [...foreign, future, young].includes(name)), []);
    const only = [backupName(at('2020-01-01'), 'manual')];
    assert.deepEqual(selectExpired(only, { now, justMade: null, keepRecent: 0, keepDaily: 0, keepWeekly: 0, keepMonthly: 0 }), [], 'the newest always stays');
  });

  test('BK-07 and BK-08: nothing is removed for a failed backup, and foreign files are never touched', async (t) => {
    const broken = {};
    const office = createOffice(t, { work: { ...jobs, publish: (input) => publish(input, { ...realDisk, ...broken }) } });
    const { backupsDir } = office.paths;
    const { name } = await office.manager.run('manual');
    const many = [...Array(25).keys()].map((minute) => backupName(at('2026-11-30', `10:${minute + 10}`), 'change'));
    for (const old of many) copyFileSync(office.fileOf(name), path.join(backupsDir, old));
    const impostor = backupName(at('2026-11-30', '09:00'), 'change');
    const damagedAside = 'damaged-records-20200101-100000.db';
    const oldPartial = `${name}.0123456789ab.partial`;
    const freshPartial = `${name}.ba9876543210.partial`;
    for (const file of [impostor, damagedAside, 'accounts 2019.zip', 'notes.txt', oldPartial, freshPartial]) {
      writeFileSync(path.join(backupsDir, file), 'not a backup');
    }
    office.clock = at('2026-12-01', '12:00');
    utimesSync(path.join(backupsDir, oldPartial), at('2026-11-01'), at('2026-11-01'));
    utimesSync(path.join(backupsDir, freshPartial), office.clock, office.clock);

    const before = readdirSync(backupsDir);
    broken.freeBytes = async () => 0;
    assert.equal((await office.manager.run('manual')).ok, false);
    assert.deepEqual(readdirSync(backupsDir), before, 'a failed backup removes nothing');

    delete broken.freeBytes;
    assert.equal((await office.manager.run('manual')).ok, true);
    const after = readdirSync(backupsDir);
    for (const file of [impostor, damagedAside, 'accounts 2019.zip', 'notes.txt', freshPartial]) assert.ok(after.includes(file), file);
    assert.equal(after.includes(oldPartial), false, 'an old half-written file is cleaned up');
    assert.equal(after.filter((file) => many.includes(file)).length, 8, '10 recent ones, two of them from today');
  });
});

describe('before a migration (S-04)', () => {
  const input = (office) => ({ ...office.paths, appVersion: '1.1.0', now: () => office.clock, logger: office.logger });

  test('makes a verified copy while the records are open, and lists it', async (t) => {
    const office = createOffice(t);
    office.bill();
    const { name } = await backupBeforeMigration(input(office));
    assert.equal(name, 'lakshitha-backup-20261201-100000-pre_migration.zip');
    assert.deepEqual((await unpack(t, office.fileOf(name))).manifest.figures, office.figures());
    assert.deepEqual(office.rows().map((row) => [row.trigger_type, row.status]), [['pre_migration', 'success']]);
  });

  test('throws when there is no verified copy', async (t) => {
    const office = createOffice(t);
    const full = { ...jobs, publish: (request) => publish(request, { ...realDisk, freeBytes: async () => 0 }) };
    await assert.rejects(backupBeforeMigration({ ...input(office), work: full }), { code: 'DISK_FULL' });
    office.close();
    const bytes = readFileSync(office.paths.databaseFile);
    bytes.fill(0x55, 8192, bytes.length - 4096);
    writeFileSync(office.paths.databaseFile, bytes);
    await assert.rejects(backupBeforeMigration(input(office)), { code: 'BACKUP_CHECK_FAILED' });
    assert.deepEqual(office.backups(), []);
    assert.deepEqual(readFileSync(office.paths.databaseFile), bytes, 'the damaged file was only read');
  });
});

describe('operations for the window (S-02)', () => {
  test('folders and files are chosen by the main process, and the page sees tokens', async (t) => {
    const synced = makeFolder(t, 'synced');
    const usb = makeFolder(t, 'usb');
    const answers = { folder: null, file: null, restored: [] };
    const office = createOffice(t, {
      work: jobs,
      desktop: {
        pickFolder: async () => answers.folder, pickBackupFile: async () => answers.file,
        restoreFrom: async (file) => { answers.restored.push(file); return { restored: true }; },
      },
    });
    assert.equal(await office.call('backup:chooseSyncedFolder'), null);
    answers.folder = office.folder;
    assert.equal((await office.registry.call('backup:chooseSyncedFolder')).error.code, 'FOLDER_UNUSABLE');
    answers.folder = synced;
    assert.equal((await office.call('backup:chooseSyncedFolder')).synced.folder, synced);
    const { name } = await office.call('backup:run');
    answers.folder = usb;
    assert.equal((await office.call('backup:copyToFolder')).ok, true);

    const list = await office.call('backup:available');
    assert.equal(list.length, 4, 'two backups, each in two folders');
    const history = await office.call('backup:history', { page: 1, pageSize: 2 });
    assert.deepEqual([history.rows.length, history.total], [2, 5]);
    for (const answer of [list, history]) {
      for (const folder of [office.folder, synced, usb]) assert.equal(JSON.stringify(answer).includes(path.basename(folder)), false, 'no folder path');
    }
    const { token } = list.find((entry) => entry.name === name && entry.location === 'local');
    const inspection = await office.call('backup:inspect', { token });
    assert.equal(inspection.restorable, true);
    const [{ activity_logs: inBackup, ...stored }, { activity_logs: now, ...current }] = [
      inspection.figures.counts, (await office.call('backup:currentFigures')).counts,
    ];
    assert.deepEqual(current, stored, 'the same figures, read the same way');
    assert.equal(now >= inBackup, true);

    assert.equal(await office.call('backup:chooseFile'), null);
    answers.file = office.fileOf(name);
    const chosen = await office.call('backup:chooseFile');
    assert.deepEqual([chosen.token, chosen.inspection.restorable], [token, true]);

    for (const wrong of [{ token }, { token, confirmation: 'restore' }, { file: answers.file, confirmation: 'RESTORE' }]) {
      assert.equal((await office.registry.call('backup:restore', wrong)).error.code, 'VALIDATION');
    }
    assert.equal((await office.registry.call('backup:restore', { token: 'made-up-token', confirmation: 'RESTORE' })).error.code, 'NOT_FOUND');
    assert.deepEqual(answers.restored, []);
    await office.call('backup:restore', { token, confirmation: 'RESTORE' });
    assert.deepEqual(answers.restored, [answers.file]);

    assert.equal((await office.call('backup:clearSyncedFolder')).synced, null);
    assert.equal((await office.call('backup:status')).attention.code, 'NO_SECOND_COPY');
  });

  test('F-03: the highest invoice number is kept beside the records at once', (t) => {
    const office = createOffice(t);
    office.bill();
    office.bill();
    assert.equal(readMarker(office.paths.markerFile).highestInvoice, 2);
    const before = statSync(office.paths.markerFile).mtimeMs;
    office.spend();
    assert.equal(statSync(office.paths.markerFile).mtimeMs, before, 'written only when the number grows');
  });
});
