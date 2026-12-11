/** The first day, a new computer, and the day the records cannot be opened (S-07, RS-02). Invented data only. */
import { _electron as electron } from '@playwright/test';
import { mkdtempSync, openSync, closeSync, readdirSync, rmSync, writeSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from './support/office.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const scratch = () => mkdtempSync(path.join(tmpdir(), 'lakshitha-start-'));
const recordsOf = (office) => path.join(office.folder, 'business.db');

async function setUp(office) {
  const { page } = office;
  const next = page.getByRole('button', { name: 'Next' });
  await page.getByLabel('Business name').fill('Test Catering');
  await page.getByLabel('Phone number').fill('011 000 0000');
  await next.click();
  await page.getByLabel('Add a name').fill('Test Nimali');
  await page.getByRole('button', { name: 'Add name' }).click();
  await next.click();
  await page.getByLabel('Do this later').check();
  await next.click();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.waitForSelector('.sidebar'); // one name, so nobody is asked who is working
}

test.describe('an empty computer', () => {
  test.use({ records: 'empty' });

  test('setup asks only for what is needed, keeps the typing and ends in an empty program', async ({ office }) => {
    const { page } = office;
    const next = page.getByRole('button', { name: 'Next' });
    await office.shot('setup-business');
    await next.click();
    await expect(page.getByText('Business name is missing')).toBeVisible();
    await page.getByLabel('Business name').fill('Half typed');
    await office.restart({ begin: false });
    await expect(office.page.getByLabel('Business name')).toHaveValue('Half typed');

    await setUp(office);
    await expect(office.page.getByText('Setup is done.')).toBeVisible();
    await office.shot('first-dashboard');
    const { business, backup } = await office.call('settings:get');
    expect([business.name, business.phone, backup.syncedFolder]).toEqual(['Test Catering', '011 000 0000', '']);
    for (const address of ['/bookings', '/calendar', '/customers', '/rentals/dispatch', '/rentals/returns', '/rentals/losses', '/items', '/menu',
      '/costing', '/invoices', '/payments', '/expenses', '/accounting', '/reports', '/activity', '/backup', '/settings']) {
      await office.go(address);
      await expect(office.page.locator('.content'), address).not.toContainText(/could not|undefined|NaN|null/i);
    }
  });

  test('a backup from another computer brings everything, without setup (RS-02)', async ({ office }) => {
    const usb = scratch();
    try {
      await setUp(office);
      await office.call('customers:create', { requestId: 'e2e-start-customer-1', name: 'Test Moved Customer', phone: '077 000 0001', phoneAlt: '', address: '', email: '', notes: '' });
      await office.answerFileWindows(usb);
      expect((await office.call('backup:copyToFolder')).ok).toBe(true);
      const [name] = readdirSync(usb, { recursive: true }).filter((file) => String(file).endsWith('.zip'));

      // The other computer: the same program, and nothing in its folder.
      await office.restart({
        begin: false,
        before: () => { for (const entry of readdirSync(office.folder)) rmSync(path.join(office.folder, entry), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); },
      });
      await office.page.getByRole('button', { name: 'Use a backup from another computer' }).click();
      await office.answerFileWindows(path.join(usb, String(name)));
      await office.dialog.getByRole('button', { name: 'Choose a backup file...' }).click();
      await expect(office.dialog).toContainText('This backup passed its check');
      await office.shot('setup-restore');
      await office.dialog.getByLabel('Type RESTORE to continue').fill('RESTORE');
      await office.dialog.getByRole('button', { name: 'Restore this backup' }).click();
      await office.page.waitForSelector('.sidebar', { timeout: 30_000 });
      expect((await office.call('customers:list', { search: 'Test Moved' })).total).toBe(1);
      office.problems.length = 0; // the page loads again during the restore and drops what it was asking
    } finally { rmSync(usb, { recursive: true, force: true }); }
  });
});

test('missing records lead to the recovery screen, and a backup brings them back (S-07)', async ({ office }) => {
  const before = await office.call('backup:currentFigures');
  const made = await office.call('backup:run');
  expect(made.ok).toBe(true);
  await office.restart({ begin: false, before: () => { for (const end of ['', '-wal', '-shm']) rmSync(recordsOf(office) + end, { force: true }); } });
  const { page } = office;
  await expect(page.getByRole('heading', { name: 'The business data could not be opened' })).toBeVisible();
  await expect(page.getByText('the data file is missing')).toBeVisible();
  await office.shot('recovery');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'The business data could not be opened' })).toBeVisible();

  await page.getByRole('button', { name: 'Restore from a backup' }).click();
  await office.dialog.getByRole('radio').first().check();
  await expect(office.dialog).toContainText('This backup passed its check');
  // The newest backup is the one just asked for, or the start-up backup when that one finished a moment later
  // (seen on 2026-12-11: both in the same second). Either holds the records of this test.
  const stamp = made.name.match(/^lakshitha-backup-(\d{8}-\d{4})/)[1];
  await expect(office.dialog).toContainText(new RegExp(`lakshitha-backup-${stamp}\\d{2}-(manual|startup)\\.zip`));
  await office.shot('recovery-restore');
  await office.dialog.getByRole('button', { name: 'Restore this backup' }).click();
  await expect(office.dialog).toContainText('Type RESTORE in capital letters');
  await office.dialog.getByLabel('Type RESTORE to continue').fill('RESTORE');
  await office.dialog.getByRole('button', { name: 'Restore this backup' }).click();
  await page.getByRole('button', { name: 'Continue' }).click({ timeout: 30_000 });
  await page.waitForSelector('.sidebar');
  const after = await office.call('backup:currentFigures');
  expect([after.counts.bookings, after.counts.payments, after.netReceivedCents, after.unitsOwned])
    .toEqual([before.counts.bookings, before.counts.payments, before.netReceivedCents, before.unitsOwned]);
  office.problems.length = 0; // the page loads again during the restore and drops what it was asking
});

test('damaged records are never opened, and starting empty needs typed words and keeps the old file (S-07)', async ({ office }) => {
  await office.restart({
    begin: false,
    before: () => {
      for (const end of ['-wal', '-shm']) rmSync(recordsOf(office) + end, { force: true });
      const file = openSync(recordsOf(office), 'r+');
      writeSync(file, Buffer.alloc(40_960, 0xa5), 0, 40_960, 8_192);
      closeSync(file);
    },
  });
  const { page } = office;
  await expect(page.getByText('Problem found: the data file did not pass its safety check.')).toBeVisible();
  await page.getByRole('button', { name: 'Start with empty records...' }).click();
  await office.dialog.getByRole('button', { name: 'Start with empty records' }).click();
  await expect(office.dialog).toContainText('Type START EMPTY in capital letters');
  await office.dialog.getByLabel('Type START EMPTY to continue').fill('START EMPTY');
  await office.dialog.getByRole('button', { name: 'Start with empty records' }).click();
  await expect(page.getByLabel('Business name')).toBeVisible({ timeout: 30_000 });
  expect(readdirSync(office.folder, { recursive: true }).some((name) => /Old records set aside .*business\.db$/.test(String(name)))).toBe(true);
  office.problems.length = 0;
});

test('records in a synced folder are refused with the reason, and no restore is offered there (S-06)', async () => {
  const base = scratch();
  const folder = path.join(base, 'OneDrive', 'Lakshitha records');
  const app = await electron.launch({ executablePath: createRequire(import.meta.url)('electron'), args: [ROOT, `--data-dir=${folder}`], cwd: ROOT });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'The business data could not be opened' })).toBeVisible();
    await expect(page.getByRole('paragraph').filter({ hasText: /OneDrive, Google Drive or a similar program copies to the internet/ })).toBeVisible();
    await expect(page.getByText('Problem found: the data file could not be opened.')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Restore from a backup' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Close the app' })).toBeVisible();
  } finally {
    const ended = new Promise((resolve) => { app.process().once('exit', resolve); });
    await app.evaluate(({ app: program }) => program.exit(0)).catch(() => {});
    await ended;
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
