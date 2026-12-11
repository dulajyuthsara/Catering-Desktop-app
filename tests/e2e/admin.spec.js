/** Backup, restore and settings (Q28-Q31, S-07, S-08, PC-15). Invented data only. */
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from './support/office.js';

const scratch = () => mkdtempSync(path.join(tmpdir(), 'lakshitha-admin-'));
const backupsIn = (folder) => readdirSync(folder, { recursive: true }).filter((name) => /lakshitha-backup-.*\.zip$/.test(String(name)));

test('Back up now makes a checked file on disk and says where each copy went (Q28, S-08)', async ({ office }) => {
  const { page } = office;
  await office.go('/backup');
  const before = backupsIn(office.folder).length;
  await page.getByRole('button', { name: 'Back up now' }).first().click();
  await expect(office.main).toContainText('Backup made and checked.');
  await expect(office.main).toContainText('This computer');
  expect(backupsIn(office.folder).length).toBe(before + 1);
  const status = await office.call('backup:status');
  expect(status.local.lastSuccess.trigger).toBe('manual');
  await expect(office.main).toContainText('Last good backup');
  // S-08: nothing on the page may claim the data is in the cloud.
  const text = (await office.main.innerText()).toLowerCase();
  for (const word of ['in the cloud', 'uploaded', 'online backup']) expect(text).not.toContain(word);
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);
  await office.shot('backup-page');
});

test('a copy goes to a folder chosen in the Windows window, and a closed window changes nothing', async ({ office }) => {
  const folder = scratch();
  try {
    await office.go('/backup');
    await office.answerFileWindows(null);
    await office.page.getByRole('button', { name: 'Copy to another folder or USB drive' }).click();
    await expect(office.main).not.toContainText('Backup made');
    expect(backupsIn(folder)).toHaveLength(0);

    await office.answerFileWindows(folder);
    await office.page.getByRole('button', { name: 'Copy to another folder or USB drive' }).click();
    await expect(office.main).toContainText('The folder you chose');
    expect(backupsIn(folder)).toHaveLength(1);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('a damaged file is refused in the restore dialog, and nothing is replaced (S-07)', async ({ office }) => {
  const folder = scratch();
  const file = path.join(folder, 'lakshitha-backup-20260101-100000-manual.zip');
  writeFileSync(file, 'this is not a backup');
  try {
    await office.go('/backup');
    const before = await office.call('expenses:list', { pageSize: 1 });
    await office.page.getByRole('button', { name: 'Restore from a backup' }).click();
    await office.answerFileWindows(file);
    await office.dialog.getByRole('button', { name: 'Choose a backup file...' }).click();
    await expect(office.dialog).toContainText('This backup cannot be used.');
    await expect(office.dialog.getByRole('button', { name: 'Next' })).toBeHidden();
    expect((await office.call('expenses:list', { pageSize: 1 })).total).toBe(before.total);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('a restore brings back the earlier records and the program still works (S-07)', async ({ office }) => {
  const { page } = office;
  await office.go('/backup');
  await page.getByRole('button', { name: 'Back up now' }).first().click();
  await expect(office.main).toContainText('Backup made and checked.');

  const [category] = await office.call('expenseCategories:list', {});
  await office.call('expenses:record', {
    requestId: 'e2e-after-backup-0001', categoryId: category.id, description: 'Test after the backup', amountCents: 12_300,
    entryDate: (await office.call('app:bootstrap')).today, method: 'cash', reference: '', notes: '',
  });
  expect((await office.call('expenses:list', { search: 'Test after the backup' })).total).toBe(1);

  await office.go('/backup');
  await office.main.getByRole('button', { name: /^Actions for the backup/ }).first().click();
  await page.getByRole('menuitem', { name: 'Restore this backup' }).click();
  const dialog = office.dialog;
  await expect(dialog).toContainText('This backup passed its check');
  await expect(dialog).toContainText('In this backup');
  await office.shot('restore-check');
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByRole('button', { name: 'Restore this backup' }).click();
  await expect(dialog).toContainText('Type RESTORE to continue.');
  await dialog.getByLabel('Type RESTORE to continue').fill('restore');
  await dialog.getByRole('button', { name: 'Restore this backup' }).click();
  await expect(dialog).toContainText('capital letters');
  await office.shot('restore-confirm');
  await dialog.getByLabel('Type RESTORE to continue').fill('RESTORE');
  await dialog.getByRole('button', { name: 'Restore this backup' }).click();

  // The program loads again by itself. Wait for the page, then ask what is really saved.
  await page.waitForLoadState('load');
  await page.waitForSelector('.sidebar, button:has-text("Continue")', { timeout: 30_000 });
  if (await page.getByRole('button', { name: 'Continue' }).isVisible().catch(() => false)) await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForSelector('.sidebar');
  // The records open again a moment after the page; the program says BUSY until then, which is its own wait signal.
  await expect.poll(async () => (await office.call('expenses:list', { search: 'Test after the backup' }).catch(() => ({ total: -1 }))).total, { timeout: 30_000 }).toBe(0);
  await office.go('/expenses');
  await expect(office.main).toContainText('This month');
  const kinds = (await office.call('backup:available')).map((entry) => entry.trigger);
  expect(kinds).toContain('pre_restore');
  office.problems.length = 0; // the reload is expected to cancel requests that were still open
});

test('business details are changed, and a missing name is refused beside the field (PC-11)', async ({ office }) => {
  const { page } = office;
  await office.go('/settings');
  await page.getByLabel('Business name').fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(office.main).toContainText('Business name is missing');
  await page.getByLabel('Business name').fill('Test Catering & Rentals');
  await page.getByLabel('Address').fill('12 Test Road, Colombo');
  await page.getByLabel('Phone number').fill('011 000 0000');
  await page.getByLabel('Invoice terms and conditions').fill('Test terms: pay within 7 days.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(office.toast).toContainText('Settings saved.');
  const { business } = await office.call('settings:get');
  expect([business.name, business.address, business.phone, business.terms]).toEqual(['Test Catering & Rentals', '12 Test Road, Colombo', '011 000 0000', 'Test terms: pay within 7 days.']);
  await expect(office.main).not.toContainText('are needed before you can issue invoices');
  await expect(page.locator('.sidebar__name')).toHaveText('Test Catering & Rentals');
  expect(await office.scrollsSideways()).toBe(false);
  await office.shot('settings-business');
});

test('typing is kept when a folder is chosen in between, and leaving asks first', async ({ office }) => {
  const { page } = office;
  const folder = scratch();
  try {
    await office.go('/settings?tab=backup');
    await page.getByLabel('Keep the newest').fill('44');
    await office.answerFileWindows(folder);
    await page.getByRole('button', { name: 'Choose folder' }).click();
    await expect(office.toast).toContainText('Backup folder saved.');
    await expect(page.getByRole('button', { name: 'Change folder' })).toBeVisible();
    await expect(page.getByLabel('Keep the newest')).toHaveValue('44');
    await page.getByRole('link', { name: 'Stock', exact: true }).click();
    await expect(office.dialog).toContainText('Leave without saving?');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(office.toast).toContainText('Settings saved.');
    expect((await office.call('settings:get')).backup).toMatchObject({ keepRecent: 44, syncedFolder: folder });
    await page.getByRole('link', { name: 'Stock', exact: true }).click();
    await expect(office.main).toContainText('Warn about low stock');
  } finally { await office.call('backup:clearSyncedFolder'); rmSync(folder, { recursive: true, force: true }); }
});

test('every section opens, shows its words and fits the screen', async ({ office }) => {
  for (const tab of ['business', 'invoices', 'reminders', 'stock', 'backup', 'staff', 'printing']) {
    await office.go(`/settings?tab=${tab}`);
    expect(await office.scrollsSideways(), tab).toBe(false);
    expect(await office.cutOffAmounts(), tab).toEqual([]);
  }
  await expect(office.main).toContainText('A4');
  await expect(office.main).toContainText('cannot choose the printer');
  await office.go('/settings?tab=staff');
  await expect(office.main).toContainText('Names of people who use the program');
  await office.go('/settings?tab=invoices');
  await expect(office.main).toContainText(/Next invoice number\s*INV-/);
  await office.shot('settings-invoices');
});

test('invoice numbers only go up (F-03)', async ({ office }) => {
  const { page } = office;
  const { invoiceNumbering } = await office.call('settings:get');
  await office.go('/settings?tab=invoices');
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await office.dialog.getByLabel('Next invoice number').fill('1');
  await office.dialog.getByRole('button', { name: 'Save numbering' }).click();
  await expect(office.dialog).toContainText('is already used');
  await office.dialog.getByLabel('Next invoice number').fill(String(invoiceNumbering.lastValue + 50));
  await office.dialog.getByRole('button', { name: 'Save numbering' }).click();
  await expect(office.toast).toContainText('Invoice numbering saved.');
  expect((await office.call('settings:get')).invoiceNumbering.nextNumber).toMatch(String(invoiceNumbering.lastValue + 50));
});

test('a staff name is added and stopped, and the history keeps it (Q27, PC-15)', async ({ office }) => {
  const { page } = office;
  await office.go('/settings?tab=staff');
  await page.getByRole('button', { name: 'Add a name' }).click();
  await office.dialog.getByRole('button', { name: 'Save name' }).click();
  await expect(office.dialog).toContainText('Name is missing');
  await office.dialog.getByLabel('Name').fill('Test Kamala');
  await office.dialog.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Test Kamala' })).toBeVisible();
  let list = await office.call('operators:list');
  expect(list.find((operator) => operator.name === 'Test Kamala').active).toBe(true);

  await page.getByRole('listitem').filter({ hasText: 'Test Kamala' }).getByRole('button', { name: 'Stop using' }).click();
  await office.dialog.getByRole('button', { name: 'Stop using this name' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Test Kamala' })).toContainText('Stopped');
  list = await office.call('operators:list');
  expect(list.find((operator) => operator.name === 'Test Kamala').active).toBe(false);
  await office.shot('settings-staff');
});

test('password sign-in is switched on, used after a sign-out, and switched off (PC-15)', async ({ office }) => {
  const { page } = office;
  await office.go('/settings?tab=staff');
  const active = (await office.call('operators:list')).filter((operator) => operator.active);
  await page.getByLabel('Ask for a password when the app opens').click();
  const dialog = office.dialog;
  await dialog.getByRole('button', { name: 'Switch on' }).click();
  await expect(dialog).toContainText('Password is missing');
  for (const { name } of active) {
    await dialog.getByLabel(`Password for ${name}`, { exact: true }).fill('test-pass-1');
    await dialog.getByLabel(`Repeat the password for ${name}`, { exact: true }).fill('test-pass-2');
  }
  await dialog.getByRole('button', { name: 'Switch on' }).click();
  await expect(dialog).toContainText('Passwords do not match');
  for (const { name } of active) await dialog.getByLabel(`Repeat the password for ${name}`, { exact: true }).fill('test-pass-1');
  await dialog.getByRole('button', { name: 'Switch on' }).click();

  const recovery = office.dialog;
  await expect(recovery).toContainText('Write down the recovery code');
  const code = (await recovery.locator('.recovery-code').innerText()).trim();
  expect(code.length).toBeGreaterThan(8);
  await recovery.getByRole('button', { name: 'Done' }).click();
  await expect(recovery).toContainText('Tick the box');
  await recovery.getByLabel(/I have written the recovery code down/).check();
  await recovery.getByRole('button', { name: 'Done' }).click();
  expect((await office.call('settings:get')).security.signInRequired).toBe(true);

  // office.restart() waits for a "Continue" button that the sign-in screen does not have, so the sign-in is driven here:
  // the person signs out, the window loads again, and the sign-in screen asks for the password.
  await office.call('session:signOut');
  await page.reload();
  await page.getByRole('button', { name: 'Sign in' }).waitFor();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Password is missing')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('do not match')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('test-pass-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForSelector('.sidebar');

  await office.go('/settings?tab=staff');
  await page.getByLabel('Ask for a password when the app opens').click();
  await office.dialog.getByLabel('Your password').fill('wrong-password');
  await office.dialog.getByRole('button', { name: 'Switch off' }).click();
  await expect(office.dialog).toContainText('not right');
  await office.dialog.getByLabel('Your password').fill('test-pass-1');
  await office.dialog.getByRole('button', { name: 'Switch off' }).click();
  await expect(office.toast).toContainText('switched off');
  expect((await office.call('settings:get')).security.signInRequired).toBe(false);
  office.problems.length = 0; // a wrong password is answered with a refusal that the window may note
});

test('every page of this group fits at three screen sizes (nothing sideways, no amount cut off)', async ({ office }) => {
  const addresses = ['/menu', '/costing', '/costing?tab=saved', '/costing/new', '/expenses', '/backup', '/settings?tab=business', '/settings?tab=backup', '/settings?tab=staff'];
  for (const [width, height] of [[1366, 728], [1920, 1000], [1092, 552]]) {
    await office.resize({ width, height });
    for (const address of addresses) {
      await office.go(address);
      const where = `${address} at ${width}x${height}`;
      expect(await office.scrollsSideways(), where).toBe(false);
      expect(await office.cutOffAmounts(), where).toEqual([]);
      if (address === '/expenses' || address === '/backup') await office.shot(`${address.slice(1)}-${width}`);
    }
  }
});
