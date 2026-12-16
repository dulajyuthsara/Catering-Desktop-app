import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { openBackup } from '../../src/main/backup/archive.js';
import { createDriveBackup, sameAccount } from '../../src/main/drive/index.js';
import { readGoogleClient } from '../../src/main/drive/google.js';
import { at, createOffice, makeFolder } from '../helpers/backup-office.js';
import { createFakeGoogle } from '../helpers/fake-google.js';

const EMAIL = 'office.test@gmail.com';
/** Not encryption. Only shows that the key passes through Windows before it is stored. */
const vault = {
  available: () => true,
  hide: (text) => Buffer.from(text).reverse().toString('base64'),
  show: (text) => Buffer.from(text, 'base64').reverse().toString(),
};

/** An office whose browser answers like a person, with the real backup code and the real Drive code. */
function createDriveOffice(t, { google = createFakeGoogle(), person = (address) => google.visit(address), ...options } = {}) {
  const visits = [];
  const office = createOffice(t, {
    ...options,
    drive: ({ folder, logger, clock }) => createDriveBackup({
      file: path.join(folder, 'google-drive.json'), client: () => google.client, fetch: google.fetch, vault, logger, clock, closingMs: 50,
      openBrowser: async (address) => { visits.push(address); setImmediate(async () => { visits.push(await person(address)); }); },
      ...options.drive,
    }),
  });
  office.services.desktop.connectDrive = (input) => office.manager.connectDrive(input);
  return Object.assign(office, {
    google, visits,
    noted: () => JSON.parse(readFileSync(path.join(office.folder, 'google-drive.json'), 'utf8')),
    connect: (email = EMAIL) => office.call('backup:connectDrive', { email }),
    async refuses(channel, input, code) {
      const result = await office.registry.call(channel, input);
      assert.equal(result.ok, false);
      assert.equal(result.error.code, code, result.error.message);
      return result.error;
    },
  });
}
const driveResult = (result) => result.destinations.find(({ destination }) => destination === 'google_drive');

describe('connecting Google Drive (Q28, PC-16, ADR 0012)', () => {
  test('the address is only a hint, Google decides, and a first backup is saved and checked at once', async (t) => {
    const office = createDriveOffice(t);
    office.bill();
    const result = await office.connect();
    assert.equal(office.visits[1].loginHint, EMAIL);
    assert.match(office.visits[1].text, /Google has answered/);
    assert.deepEqual([driveResult(result).ok, driveResult(result).message], [true, `Saved in the Google Drive of ${EMAIL} and checked.`]);
    const { drive, attention } = await office.call('backup:status');
    assert.deepEqual([drive.connected, drive.email, drive.lastSuccess.name, drive.problem], [true, EMAIL, result.name, null]);
    assert.equal(attention, null, 'the Drive is the second copy');
    assert.deepEqual(office.google.folders().map(({ name }) => name), ['Lakshitha Catering backups']);
    assert.deepEqual(office.google.backups().map(({ name }) => name), [result.name]);
    assert.deepEqual(office.google.backups()[0].bytes, readFileSync(office.fileOf(result.name)));
  });

  test('the key is never stored in the open, shown to the page, logged or put into a backup', async (t) => {
    const office = createDriveOffice(t);
    await office.connect();
    const [key] = office.google.permissions;
    const { bytes } = office.google.backups()[0];
    const copy = path.join(makeFolder(t, 'key'), 'copy.zip');
    writeFileSync(copy, bytes);
    const target = path.join(makeFolder(t, 'key'), 'x.db');
    await openBackup({ file: copy, target });
    const hidden = office.noted().key;
    assert.equal(vault.show(hidden), key);
    for (const [place, text] of Object.entries({
      file: JSON.stringify(office.noted()), page: JSON.stringify(await office.call('backup:status')), log: JSON.stringify(office.log), backup: readFileSync(target, 'latin1'),
    })) assert.ok(!text.includes(key), place);
    assert.ok(!readFileSync(target, 'latin1').includes(hidden));
  });

  test('another account than the typed one is refused, and its permission is ended', async (t) => {
    const office = createDriveOffice(t, { google: createFakeGoogle({ account: 'somebody.else@gmail.com' }) });
    const error = await office.refuses('backup:connectDrive', { email: EMAIL }, 'DRIVE_OTHER_ACCOUNT');
    assert.match(error.message, /somebody\.else@gmail\.com, but typed office\.test@gmail\.com/);
    assert.equal(error.details.fields.email, 'Not the account that signed in');
    assert.equal(office.google.permissions.size, 0);
    assert.equal(existsSync(path.join(office.folder, 'google-drive.json')), false);
    assert.equal(office.google.backups().length, 0);
  });

  test('the same Gmail account in another spelling is accepted', () => {
    assert.equal(sameAccount('Office.Test@gmail.com', 'officetest@GMAIL.com'), true);
    assert.equal(sameAccount('officetest+backup@gmail.com', 'office.test@googlemail.com'), true);
    assert.equal(sameAccount('office.test@example.com', 'officetest@example.com'), false, 'dots count outside Gmail');
    assert.equal(sameAccount('a@gmail.com', 'a@example.com'), false);
  });

  test('refusing at Google, cancelling, waiting too long and no internet connect nothing', async (t) => {
    const refused = createDriveOffice(t, { person: (address) => refused.google.visit(address, { allow: false }) });
    assert.match((await refused.refuses('backup:connectDrive', { email: EMAIL }, 'DRIVE_NOT_ALLOWED')).message, /nothing was connected/);

    const cancelled = createDriveOffice(t, { person: () => cancelled.call('backup:cancelDrive') });
    assert.equal(await cancelled.connect(), null);

    const slow = createDriveOffice(t, { person: async () => {}, drive: { signInMs: 30 } });
    await slow.refuses('backup:connectDrive', { email: EMAIL }, 'DRIVE_NO_ANSWER');

    const offline = createDriveOffice(t);
    offline.google.trouble = 'offline';
    assert.match((await offline.refuses('backup:connectDrive', { email: EMAIL }, 'DRIVE_NOT_CONNECTED')).message, /internet/);
    for (const office of [refused, cancelled, slow, offline]) {
      const { drive } = await office.call('backup:status');
      assert.deepEqual([drive.connected, drive.connecting], [false, false]);
      assert.equal(office.google.permissions.size, 0);
    }
  });

  test('an answer that does not belong to this question is ignored', async (t) => {
    const answers = [];
    const office = createDriveOffice(t, { person: async (address) => {
      answers.push(await office.google.visit(address, { state: 'forged' }));
      answers.push(await office.google.visit(address));
    } });
    await office.connect();
    assert.deepEqual(answers.map(({ status }) => status), [404, 200]);
  });

  test('a wrong address, a second attempt and an unprepared copy of the program are refused', async (t) => {
    const office = createDriveOffice(t, { person: async () => {} });
    for (const email of ['', 'name', 'name@', 'a b@gmail.com']) await office.refuses('backup:connectDrive', { email }, 'VALIDATION');
    const first = office.connect();
    await office.refuses('backup:connectDrive', { email: EMAIL }, 'INVALID_STATE');
    assert.equal((await office.call('backup:status')).drive.connecting, true);
    await office.call('backup:cancelDrive');
    assert.equal(await first, null);

    const unprepared = createDriveOffice(t, { drive: { client: () => null } });
    assert.equal((await unprepared.call('backup:status')).drive.available, false);
    await unprepared.refuses('backup:connectDrive', { email: EMAIL }, 'DRIVE_NOT_PREPARED');
  });

  test('the file from Google Cloud is read, and anything else counts as not prepared', (t) => {
    const file = path.join(makeFolder(t, 'client'), 'google-oauth.json');
    assert.equal(readGoogleClient(file), null);
    writeFileSync(file, '{"web":{"client_id":"x"}}');
    assert.equal(readGoogleClient(file), null, 'the wrong kind of client');
    writeFileSync(file, '{"installed":{"client_id":"x","project_id":"p","client_secret":"y","redirect_uris":["http://localhost"]}}');
    assert.deepEqual(readGoogleClient(file), { id: 'x', secret: 'y' });
  });
});

describe('copies in Google Drive', () => {
  test('a change is saved there by itself, into the same folder, also after a restart', async (t) => {
    const office = createDriveOffice(t);
    await office.connect();
    office.manager.start();
    office.spend();
    await office.pass(4);
    assert.equal(office.google.backups().length, 2);
    await office.manager.stop();
    office.close();
    office.clock = new Date(office.clock.getTime() + 60_000);
    office.open();
    office.manager.start();
    office.spend();
    await office.pass(4);
    assert.equal(office.google.backups().length, 3);
    assert.equal(office.google.folders().length, 1);
    assert.equal(office.visits.length, 2, 'Google asked only once');
  });

  test('RS-02: a copy from the Drive brings the records back on another computer', async (t) => {
    const office = createDriveOffice(t);
    office.bill();
    office.spend();
    await office.connect();
    const { name, bytes } = office.google.backups()[0];
    const figures = office.figures();
    const file = path.join(makeFolder(t, 'download'), name);
    writeFileSync(file, bytes);
    const other = createOffice(t, { setUp: false });
    await other.restore(file);
    figures.counts.activity_logs += 1; // the restore itself is recorded
    assert.deepEqual(other.figures(), figures);
    other.reconcile();
  });

  test('without internet the backup on this computer is safe, the Drive gets it later, and only a whole day is a warning', async (t) => {
    const office = createDriveOffice(t);
    await office.connect();
    office.manager.start();
    office.google.trouble = 'offline';
    office.spend();
    const result = await office.manager.run('manual');
    assert.deepEqual([result.ok, driveResult(result).ok, driveResult(result).code], [true, false, 'OFFLINE']);
    assert.match(result.message, /could not be reached.*The backup on this computer is safe/);
    assert.equal(office.manager.status().attention, null);

    office.clock = new Date(office.clock.getTime() + 25 * 3_600_000);
    await office.tick();
    assert.deepEqual([office.manager.status().attention.code, office.manager.status().attention.level], ['GOOGLE_OFFLINE', 'warning']);

    office.google.trouble = null;
    const asked = office.google.requests.length;
    await office.pass(10);
    assert.equal(office.google.requests.length, asked, 'not again at once');
    await office.pass(6);
    assert.deepEqual(office.google.backups().at(-1).name, result.name);
    assert.equal(office.backups().length, 2, 'the same backup was sent, no new one was made');
    assert.equal(office.manager.status().attention, null);
  });

  test('a first copy that never worked becomes a warning after a day, in spite of the retries', async (t) => {
    const office = createDriveOffice(t);
    office.google.trouble = 'full';
    assert.equal(driveResult(await office.connect()).ok, false);
    office.google.trouble = 'offline';
    office.manager.start();
    for (let hour = 0; hour < 26; hour += 1) {
      office.clock = new Date(office.clock.getTime() + 3_600_000);
      await office.tick();
    }
    assert.equal(office.manager.status().attention.code, 'GOOGLE_OFFLINE');
  });

  test('a permission ended at Google asks to connect again and is not tried for ever', async (t) => {
    const office = createDriveOffice(t);
    await office.connect();
    office.manager.start();
    office.google.endPermissions();
    office.clock = new Date(office.clock.getTime() + 2 * 3_600_000);
    office.spend();
    const result = await office.manager.run('manual');
    assert.deepEqual([result.ok, driveResult(result).code], [true, 'RECONNECT']);
    assert.match(office.manager.status().attention.message, /Connect it again in Settings/);
    const asked = office.google.requests.length;
    await office.pass(40);
    assert.equal(office.google.requests.length, asked);
    await office.call('backup:disconnectDrive');
    assert.equal(driveResult(await office.connect()).ok, true);
    assert.equal(office.manager.status().attention, null);
  });

  test('a full Drive and a copy that arrived damaged are never called saved', async (t) => {
    const office = createDriveOffice(t);
    await office.connect();
    for (const [trouble, code, words] of [['full', 'DRIVE_FULL', /is full/], ['corrupt', 'COPY_MISMATCH', /does not count/]]) {
      office.google.trouble = trouble;
      office.spend();
      office.clock = new Date(office.clock.getTime() + 60_000);
      const result = await office.manager.run('manual');
      assert.deepEqual([result.ok, driveResult(result).ok, driveResult(result).code], [true, false, code]);
      assert.match(driveResult(result).message, words);
      assert.equal(office.manager.status().attention.code, `GOOGLE_${code}`);
    }
    assert.equal(office.google.backups().length, 1, 'the damaged copy is in the bin');
  });

  test('PC-17: old copies go to the bin of the Drive, and files that are not ours stay', async (t) => {
    const office = createDriveOffice(t);
    office.services.settings.update('backup', { keepRecent: 3, keepDaily: 3, keepWeekly: 0, keepMonthly: 0 });
    await office.connect();
    const [folder] = office.google.folders();
    office.google.files.push({ id: 'foreign', name: 'wedding-photos.zip', parents: [folder.id], bytes: Buffer.from('x'), trashed: false });
    for (let day = 2; day <= 7; day += 1) {
      office.clock = at(`2026-12-0${day}`);
      office.spend();
      await office.manager.run('manual');
    }
    const names = office.google.backups().map(({ name }) => name);
    assert.ok(names.includes('wedding-photos.zip'));
    assert.deepEqual(names.filter((name) => name.startsWith('lakshitha')), office.backups().filter((name) => !name.includes('20261201')).slice(-3));
    assert.ok(office.google.files.some((file) => file.trashed), 'in the bin, not deleted for good');
  });

  test('closing the program does not wait for a slow Drive, and the copy is made after the next start', async (t) => {
    const office = createDriveOffice(t);
    await office.connect();
    office.manager.start();
    office.spend();
    office.google.trouble = 'hang';
    const started = Date.now();
    await office.manager.stop();
    assert.ok(Date.now() - started < 10_000);
    assert.equal(office.backups().length, 2, 'the backup on this computer was finished');
    assert.equal(office.google.backups().length, 1);
    office.google.trouble = null;
    office.close();
    office.clock = new Date(office.clock.getTime() + 60_000);
    office.open();
    office.manager.start();
    await office.tick();
    assert.equal(office.google.backups().length, 2);
  });

  test('disconnecting ends the permission, keeps the copies and sends nothing more', async (t) => {
    const office = createDriveOffice(t);
    await office.connect();
    const status = await office.call('backup:disconnectDrive');
    assert.equal(status.drive.connected, false);
    assert.equal(status.attention.code, 'NO_SECOND_COPY');
    assert.equal(office.google.permissions.size, 0);
    assert.equal(office.google.backups().length, 1);
    office.spend();
    assert.equal(driveResult(await office.manager.run('manual')), undefined);
    const summaries = office.db.prepare("SELECT summary FROM activity_logs WHERE entity_ref = 'backup' ORDER BY id").all().map((row) => row.summary);
    assert.deepEqual(summaries, [`Connected Google Drive for backups (${EMAIL})`, 'Disconnected Google Drive from the backups']);
  });
});
