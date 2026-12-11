/** Expenses (Q20, Q23, Q24, F-06): recorded, corrected and reversed, never edited. Invented data only. */
import { expect, test } from './support/office.js';

const listed = (office, search) => office.call('expenses:list', { search, pageSize: 50 });

test('an expense is recorded, corrected and reversed, and every step stays in the list (F-06)', async ({ office }) => {
  const { page, dialog } = office;
  await office.go('/expenses');
  await page.getByRole('button', { name: 'Record expense' }).first().click();
  await dialog.getByRole('button', { name: 'Record expense' }).click();
  await expect(dialog).toContainText('Category is missing');
  await expect(dialog).toContainText('Description is missing');
  await expect(dialog).toContainText('Amount is missing');
  await expect(dialog).toContainText('Paid by is missing');
  await expect(dialog).not.toContainText('Booking');

  const [first] = await office.call('expenseCategories:list', {});
  await dialog.getByLabel('Category').selectOption(String(first.id));
  await dialog.getByLabel('Description').fill('Test gas cylinders');
  await dialog.getByLabel('Amount').fill('8400');
  await dialog.getByLabel('Cash', { exact: true }).check();
  await dialog.getByRole('button', { name: 'Record expense' }).click();
  await expect(office.toast).toContainText('Expense of LKR 8,400.00 recorded.');
  await expect(office.main).toContainText('Test gas cylinders');

  let { rows } = await listed(office, 'Test gas cylinders');
  expect(rows).toHaveLength(1);
  const original = rows[0];
  expect([original.amountCents, original.method, original.type]).toEqual([840_000, 'cash', 'expense']);

  await office.main.getByRole('button', { name: `Actions for ${original.ref}` }).click();
  await page.getByRole('menuitem', { name: 'Correct' }).click();
  await dialog.getByRole('button', { name: 'Save correction' }).click();
  await expect(dialog).toContainText('Reason is missing');
  await dialog.getByLabel('Amount').fill('8,640.00');
  await dialog.getByLabel('Reason').fill('Wrong amount typed');
  await dialog.getByRole('button', { name: 'Save correction' }).click();
  await expect(office.toast).toContainText('corrected');

  ({ rows } = await listed(office, 'Test gas cylinders'));
  expect(rows.map((row) => [row.type, row.amountCents, row.signedCents]).sort()).toEqual([
    ['expense', 840_000, 840_000], ['expense', 864_000, 864_000], ['reversal', 840_000, -840_000],
  ].sort());
  const standing = rows.find((row) => row.type === 'expense' && !row.reversedById);
  expect(standing.amountCents).toBe(864_000);
  await expect(office.main).toContainText('Correction');
  await expect(office.main).toContainText('Reversed');

  await office.main.getByRole('button', { name: `Actions for ${standing.ref}` }).click();
  await page.getByRole('menuitem', { name: 'Reverse' }).click();
  await dialog.getByRole('button', { name: 'Reverse expense' }).click();
  await expect(dialog).toContainText('Reason is missing');
  await dialog.getByLabel('Reason').fill('Recorded by mistake');
  await dialog.getByRole('button', { name: 'Reverse expense' }).click();
  await expect(office.toast).toContainText('reversed');
  ({ rows } = await listed(office, 'Test gas cylinders'));
  expect(rows.reduce((sum, row) => sum + row.signedCents, 0)).toBe(0);

  // A reversed entry cannot be corrected or reversed again.
  await office.main.getByRole('button', { name: `Actions for ${standing.ref}` }).click();
  await expect(page.getByRole('menuitem', { name: 'Correct' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);
  await office.shot('expenses-after');
});

test('a new category is added from the expense form, with a long Sinhala description', async ({ office }) => {
  const { page, dialog } = office;
  await office.go('/expenses');
  await page.getByRole('button', { name: 'Record expense' }).first().click();
  await dialog.getByLabel('Category').selectOption({ label: 'Add new category...' });
  await office.dialog.getByLabel('Category name').fill('Test packaging');
  await office.dialog.getByRole('button', { name: 'Save category' }).click();
  await expect(dialog.getByLabel('Category')).toHaveValue(/\d+/);

  const long = 'පොල් තෙල් සහ කුළුබඩු මිලදී ගැනීම, ශ්‍රී ලංකා වෙළඳසැලෙන්, ටැංකි තුනක් සහ පැකට් විශාල ප්‍රමාණයක්';
  await dialog.getByLabel('Description').fill(long);
  await dialog.getByLabel('Amount').fill('1234567.89');
  await dialog.getByLabel('Bank transfer').check();
  await dialog.getByRole('button', { name: 'Record expense' }).click();
  await expect(office.toast).toContainText('1,234,567.89');
  const { rows } = await listed(office, 'පොල් තෙල්');
  expect(rows[0].description).toBe(long);
  expect(rows[0].categoryName).toBe('Test packaging');
  await expect(office.main).toContainText('1,234,567.89');
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);
  await office.shot('expenses-long');
});

test('a future date is refused beside the field and keeps what was typed', async ({ office }) => {
  const { page, dialog } = office;
  await office.go('/expenses');
  await page.getByRole('button', { name: 'Record expense' }).first().click();
  const [first] = await office.call('expenseCategories:list', {});
  await dialog.getByLabel('Category').selectOption(String(first.id));
  await dialog.getByLabel('Description').fill('Test future bill');
  await dialog.getByLabel('Amount').fill('500');
  await dialog.getByLabel('Cash', { exact: true }).check();
  await dialog.getByLabel('Date paid').fill('31/12/2099');
  await dialog.getByRole('button', { name: 'Record expense' }).click();
  await expect(dialog).toContainText('cannot be in the future');
  await expect(dialog.getByLabel('Description')).toHaveValue('Test future bill');
  expect((await listed(office, 'Test future bill')).rows).toHaveLength(0);
});

test('the export buttons save the expense report to the chosen file (Q25)', async ({ office }) => {
  const { default: path } = await import('node:path');
  const { existsSync, mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  // Never inside the records folder: the program refuses to save an export there.
  const folder = mkdtempSync(path.join(tmpdir(), 'lakshitha-export-'));
  const file = path.join(folder, 'expenses-test.xlsx');
  await office.go('/expenses');
  await office.answerFileWindows(file);
  await office.page.getByRole('button', { name: 'Export to Excel' }).click();
  await expect(office.toast).toContainText('Saved');
  expect(existsSync(file)).toBe(true);
  rmSync(folder, { recursive: true, force: true });
});

test('the dashboard link opens the record dialog once, and Clear filters shows every date', async ({ office }) => {
  const { page } = office;
  await office.go('/expenses?record=1');
  await expect(office.dialog).toContainText('Record expense');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // A reload of the list (a filter change) must not open it again.
  await office.main.getByRole('searchbox', { name: 'Search expenses' }).fill('Fuel');
  await page.waitForTimeout(600);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await office.main.getByRole('searchbox', { name: 'Search expenses' }).fill('');

  const all = (await office.call('expenses:list', { pageSize: 1 })).total;
  const month = (await office.call('expenses:list', { pageSize: 1, from: (await office.call('app:bootstrap')).today.slice(0, 8) + '01' })).total;
  expect(all).toBeGreaterThan(month);
  await office.main.getByRole('button', { name: 'Clear filters' }).click();
  await expect(office.main).toContainText(`${all} expenses`);
});
