/** Food menu and menu costing (Q1-Q3, Q7, Q17, PC-07, PC-08, F-05, F-10). Invented data only. */
import { expect, test } from './support/office.js';

const SINHALA = 'බත් සහ කරි';

/** A booking that has food on it, and the first food line of it. */
async function bookingWithFood(office) {
  const { rows } = await office.call('bookings:list', { pageSize: 100 });
  for (const row of rows) {
    const booking = await office.call('bookings:get', { id: row.id });
    const item = booking.menus.flatMap((menu) => menu.items)[0];
    if (item) return { booking, item };
  }
  throw new Error('The invented records have no booking with food');
}

test('a food item with a Sinhala name is added and found by that name (Q17)', async ({ office }) => {
  const { page, dialog } = office;
  await office.go('/menu');
  await page.getByRole('button', { name: 'Add menu item' }).click();
  await dialog.getByRole('button', { name: 'Save menu item' }).click();
  await expect(dialog).toContainText('Category is missing');
  await expect(dialog).toContainText('Enter an English name, a Sinhala name, or both.');
  await expect(dialog).toContainText('Selling price is missing');

  const { id: categoryId } = (await office.call('menuCategories:list', {}))[0];
  await dialog.getByLabel('Sinhala name').fill(SINHALA);
  await dialog.getByLabel('Category').selectOption(String(categoryId));
  await dialog.getByLabel('Selling price per serving').fill('1250.50');
  await dialog.getByRole('button', { name: 'Save menu item' }).click();
  await expect(office.toast).toContainText('saved');

  await office.main.getByRole('searchbox', { name: 'Search menu items' }).fill('සහ කරි');
  await expect(office.main.getByRole('row', { name: new RegExp(SINHALA) })).toBeVisible();
  await expect(office.main).toContainText('Cost not set');
  const { rows } = await office.call('menuItems:list', { search: SINHALA });
  expect(rows).toHaveLength(1);
  expect([rows[0].sellingPriceCents, rows[0].costCents, rows[0].nameSi]).toEqual([125_050, null, SINHALA]);
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);
  await office.shot('menu-sinhala');
});

test('a changed price does not change a booking that already has the food (F-05)', async ({ office }) => {
  const { booking, item } = await bookingWithFood(office);
  const { dialog } = office;
  await office.go('/menu');
  const row = (await office.call('menuItems:get', { id: item.menuItemId }));
  await office.main.getByRole('searchbox', { name: 'Search menu items' }).fill(row.code);
  await office.main.getByRole('button', { name: new RegExp(row.nameEn || row.nameSi) }).first().click();
  await expect(dialog).toContainText('Bookings already made keep the price they were made with');
  await dialog.getByLabel('Selling price per serving').fill('9999.00');
  await dialog.getByRole('button', { name: 'Save menu item' }).click();
  await expect(office.toast).toContainText('saved');

  expect((await office.call('menuItems:get', { id: item.menuItemId })).sellingPriceCents).toBe(999_900);
  const after = (await office.call('bookings:get', { id: booking.id })).menus.flatMap((menu) => menu.items).find((line) => line.menuItemId === item.menuItemId);
  expect(after.unitPriceCents).toBe(item.unitPriceCents);
});

test('Esc asks before losing what was typed, and a food item that was never used can be deleted', async ({ office }) => {
  const { page, dialog } = office;
  await office.go('/menu');
  await page.getByRole('button', { name: 'Add menu item' }).click();
  await dialog.getByLabel('English name').fill('Test dessert');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Discard what you typed?')).toBeVisible();
  await page.getByRole('button', { name: /Keep editing|Not yet/ }).first().click();
  await expect(dialog.getByLabel('English name')).toHaveValue('Test dessert');

  const category = (await office.call('menuCategories:list', {}))[0];
  await dialog.getByLabel('Category').selectOption(String(category.id));
  await dialog.getByLabel('Selling price per serving').fill('300');
  await dialog.getByRole('button', { name: 'Save menu item' }).click();
  await expect(office.toast).toContainText('saved');

  await office.main.getByRole('button', { name: 'Actions for Test dessert' }).click();
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await office.dialog.getByRole('button', { name: 'Delete menu item' }).click();
  await expect(office.toast).toContainText('deleted');
  expect((await office.call('menuItems:list', { search: 'Test dessert' })).rows).toHaveLength(0);

  // Food that a booking uses is refused with a reason, and nothing changes.
  const { item } = await bookingWithFood(office);
  const used = await office.call('menuItems:get', { id: item.menuItemId });
  await office.main.getByRole('searchbox', { name: 'Search menu items' }).fill(used.code);
  await office.main.getByRole('button', { name: new RegExp(`Actions for`) }).first().click();
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await office.dialog.getByRole('button', { name: 'Delete menu item' }).click();
  await expect(office.main).toContainText('used in bookings');
  expect((await office.call('menuItems:get', { id: used.id })).id).toBe(used.id);
});

test('categories are added and archived from the dialog', async ({ office }) => {
  const { page } = office;
  await office.go('/menu');
  await page.getByRole('button', { name: 'Manage categories' }).click();
  await office.dialog.getByRole('button', { name: 'Add category' }).click();
  await office.dialog.getByLabel('Name in English').fill('Test sweets');
  await office.dialog.getByRole('button', { name: 'Save category' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Test sweets' })).toBeVisible();
  await page.getByRole('listitem').filter({ hasText: 'Test sweets' }).getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Test sweets' })).toHaveCount(0);
  expect((await office.call('menuCategories:list', { includeArchived: true })).some((entry) => entry.nameEn === 'Test sweets' && entry.archivedAt)).toBe(true);
});

const lkr = (cents) => `LKR ${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
const flat = (text) => text.replace(/\s/g, ' ');

async function newFood(office, nameEn, sellingPriceCents, costCents) {
  const [category] = await office.call('menuCategories:list', {});
  return office.call('menuItems:create', {
    requestId: `e2e-${nameEn.replaceAll(' ', '')}-0001`, code: `T-${nameEn.length}${sellingPriceCents}`, nameEn, nameSi: '', categoryId: category.id, description: '',
    servingUnit: '1 portion', sellingPriceCents, costCents, notes: '',
  });
}

test('a plate with an agreed price shows its estimate from the main process and is saved (PC-07, Q31, F-10)', async ({ office }) => {
  const { page, dialog } = office;
  const a = await newFood(office, 'Test rice', 40_000, 25_000);
  const b = await newFood(office, 'Test curry', 60_000, 35_000);
  await office.go('/costing/new');
  await office.pick('Add food', 'Test rice');
  await office.pick('Add food', 'Test curry');
  await page.getByLabel('Number of plates').fill('50');
  await page.getByLabel('Use an agreed price for one plate').check();
  await page.getByLabel('Agreed price per plate').fill('900');
  const input = { servings: 50, agreedPriceCents: 90_000, items: [{ menuItemId: a.id, portions: 1 }, { menuItemId: b.id, portions: 1 }] };
  const expected = await office.call('costing:calculate', input);
  await expect(office.main).toContainText('Estimated');
  await expect.poll(async () => flat(await office.main.innerText())).toContain(lkr(expected.revenueCents));
  const text = flat(await office.main.innerText());
  for (const cents of [expected.platePriceCents, expected.plateCostCents, expected.plateProfitCents, expected.costCents, expected.profitCents]) expect(text).toContain(lkr(cents));
  expect(text).toContain('They are not expenses');
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);
  await office.shot('plate-calculator');

  await page.getByRole('button', { name: 'Save this plate' }).click();
  await dialog.getByRole('button', { name: 'Save plate' }).click();
  await expect(dialog).toContainText('Plate name is missing');
  await dialog.getByLabel('Plate name').fill('Test wedding plate');
  await dialog.getByRole('button', { name: 'Save plate' }).click();
  await expect(office.toast).toContainText('Plate Test wedding plate saved.');
  const saved = (await office.call('costing:listTemplates', {})).find((entry) => entry.name === 'Test wedding plate');
  expect([saved.servings, saved.agreedPriceCents, saved.itemCount]).toEqual([50, 90_000, 2]);
  await expect(page).toHaveURL(new RegExp(`costing/${saved.id}$`));

  await office.go('/costing?tab=saved');
  await expect(office.main).toContainText('Test wedding plate');
  await office.shot('saved-plates');
});

test('a food item without a cost is named and its profit is not shown (PC-08)', async ({ office }) => {
  const { page } = office;
  await newFood(office, 'Test nocost', 50_000, null);
  await office.go('/costing/new');
  await office.pick('Add food', 'Test nocost');
  await expect(office.main).toContainText('Cost is not set for Test nocost, so the profit is not complete.');
  await expect(office.main).toContainText('Not complete');
  await expect(office.main.locator('.plate-results dd').filter({ hasText: /^-$/ }).first()).toBeVisible();

  // The cost is set in place on the margins list: Enter saves, and the profit then appears.
  // The plate was changed and not saved, so leaving asks first.
  await page.evaluate(() => { window.location.hash = '/costing'; });
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await office.main.getByRole('searchbox', { name: 'Search menu items' }).fill('Test nocost');
  await expect(office.main.getByRole('row', { name: /Test nocost/ })).toBeVisible();
  await expect(office.main).toContainText('Cost not set');
  await page.getByRole('button', { name: 'Edit cost of Test nocost' }).click();
  await page.getByLabel('Cost of Test nocost').fill('300');
  await page.keyboard.press('Enter');
  await expect(office.main.getByRole('row', { name: /Test nocost/ })).toContainText('LKR 200.00');
  expect((await office.call('menuItems:list', { search: 'Test nocost' })).rows[0].costCents).toBe(30_000);
  await office.shot('item-margins');
});

test('Save on a plate with no food shows the problem and focuses it', async ({ office }) => {
  await office.go('/costing/new');
  await office.page.getByRole('button', { name: 'Save this plate' }).click();
  await expect(office.main).toContainText('Add at least one food item first.');
  await expect(office.main.getByRole('combobox', { name: 'Add food' })).toBeFocused();
  expect((await office.call('costing:listTemplates', {})).length).toBe(0);
});
