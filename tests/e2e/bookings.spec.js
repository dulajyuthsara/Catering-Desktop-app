import { formatMoney } from '../../src/shared/money.js';
import { expect, test } from './support/office.js';

const idOf = (page) => page.evaluate(() => Number(/bookings\/(\d+)/.exec(window.location.hash)?.[1]));

async function fillEvent(office, { name, date = '2031-03-10', time = '18:30' }) {
  await office.pick('Customer', 'Amal Perera');
  await office.main.getByLabel('Event name or type').fill(name);
  await office.main.getByLabel('Event date').fill(date);
  await office.main.getByLabel('Time needed').fill(time);
}

const step = (office, name) => office.main.getByRole('button', { name: new RegExp(name) }).first().click();

async function addEquipment(office, item, quantity) {
  await office.pick('Add rental item', item);
  await office.main.getByLabel(`Quantity of ${item}`).fill(String(quantity));
}

test('a booking with food and equipment is typed, priced and confirmed (Q1-Q4, Q9, Q18)', async ({ office }) => {
  const { page, main } = office;
  await office.go('/bookings/new');
  await fillEvent(office, { name: 'Harvest dinner' });
  await main.getByRole('button', { name: 'Next: Food menu' }).click();
  await main.getByRole('button', { name: 'Add plate' }).first().click();
  await main.getByLabel('Plate name').fill('Dinner plate menu');
  await main.getByLabel('Number of plates').fill('150');
  await office.pick('Add food', 'Fried rice');
  await office.pick('Add food', 'Chicken curry');
  await main.getByRole('button', { name: 'Next: Equipment' }).click();
  await addEquipment(office, 'Dessert plate', 120);
  await expect(main.getByText('Enough', { exact: true })).toBeVisible();
  const summary = page.getByRole('complementary', { name: 'Booking summary' });
  await expect(summary).toContainText('1 plate type, 150 plates');
  await expect(summary).toContainText('1 item, 120 units');
  await office.shot('equipment');
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);
  await main.getByRole('button', { name: 'Next: Price & review' }).click();
  await main.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(office.toast).toContainText('confirmed. Stock is now set aside for it.');

  const booking = await office.call('bookings:get', { id: await idOf(page) });
  expect([booking.status, booking.rentals[0].quantity, booking.menus[0].servings, booking.receivedCents]).toEqual(['confirmed', 120, 150, 0]);
  expect(booking.contractTotalCents).toBe(booking.cateringTotalCents + booking.rentalTotalCents);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Harvest dinner');
  await office.shot('confirmed');
});

test('PC-27: a discount with a reason is taken off the total before confirming, and then stays', async ({ office }) => {
  const { page, main } = office;
  await office.go('/bookings/new');
  await fillEvent(office, { name: 'Anniversary lunch' });
  await step(office, 'Equipment');
  await addEquipment(office, 'Dessert plate', 100);
  await step(office, 'Price & review');
  const discount = main.getByLabel('Discount amount');
  const reason = main.getByLabel('Reason for the discount');
  await expect(reason).toBeHidden();
  await discount.fill('500');
  await expect(reason).toBeVisible();
  const summary = page.getByRole('complementary', { name: 'Booking summary' });
  await expect(summary).toContainText(`Less ${formatMoney(50_000)}`);
  await main.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(main.getByRole('alert').filter({ hasText: 'Booking not confirmed.' })).toContainText('Say why the discount is given.');
  await reason.fill('Regular customer');
  await office.shot('discount');
  await main.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(office.toast).toContainText('confirmed');

  const id = await idOf(page);
  const booking = await office.call('bookings:get', { id });
  expect([booking.discountCents, booking.discountReason]).toEqual([50_000, 'Regular customer']);
  expect(booking.contractTotalCents).toBe(booking.rentalTotalCents - 50_000);

  await office.go(`/bookings/${id}/edit?step=review`);
  await expect(main).toContainText(`Less ${formatMoney(50_000)} (Regular customer). Agreed when the booking was confirmed, so it stays.`);
  await expect(main.getByLabel('Discount amount')).toHaveCount(0);
  await office.go(`/bookings/new?copy=${id}`);
  await step(office, 'Price & review');
  await expect(main.getByLabel('Discount amount')).toHaveValue('');

  // Cutting the agreed booking below its discount is refused, and the Discount panel says what to do.
  await office.go(`/bookings/${id}/edit?step=review`);
  await step(office, 'Equipment');
  await main.getByLabel('Quantity of Dessert plate').fill('10');
  await step(office, 'Price & review');
  await main.getByRole('button', { name: 'Save changes' }).click();
  await expect(main.getByRole('region', { name: 'Price & review' }).locator('.line-error')).toContainText('the price cannot go below');
  expect((await office.call('bookings:get', { id })).rentals[0].quantity).toBe(100);
});

test('PC-27, PC-29: a percentage discount follows the price of a draft, and the draft gets a quotation', async ({ office }) => {
  const { page, main } = office;
  await office.go('/bookings/new');
  await fillEvent(office, { name: 'Office party' });
  await step(office, 'Equipment');
  await addEquipment(office, 'Dessert plate', 100);
  await step(office, 'Price & review');
  await main.getByRole('radio', { name: 'Percentage' }).check();
  await expect(main.getByLabel('Discount amount')).toBeHidden();
  await main.getByLabel('Discount percentage').fill('10');
  await main.getByLabel('Reason for the discount').fill('Regular customer');
  const summary = page.getByRole('complementary', { name: 'Booking summary' });
  await expect(summary).toContainText('Discount 10%');
  await main.getByRole('button', { name: 'Save draft' }).first().click();
  await expect(office.toast).toContainText('saved');
  const id = await idOf(page);
  let booking = await office.call('bookings:get', { id });
  expect([booking.status, booking.discountBp, booking.discountCents]).toEqual(['draft', 1_000, Math.round(booking.rentalTotalCents / 10)]);

  // More plates: the draft's 10% follows the new price.
  await office.go(`/bookings/${id}/edit?step=equipment`);
  await main.getByLabel('Quantity of Dessert plate').fill('200');
  await step(office, 'Price & review');
  await expect(main.getByLabel('Discount percentage')).toHaveValue('10');
  await main.getByRole('button', { name: 'Save draft' }).first().click();
  await expect(office.toast).toContainText('saved');
  booking = await office.call('bookings:get', { id });
  expect(booking.discountCents).toBe(Math.round(booking.rentalTotalCents / 10));

  await office.go(`/bookings/${id}`);
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Quotation (print or PDF)' }).click();
  await expect(office.dialog).toContainText(`Quotation for ${booking.ref}`);
  await expect(office.dialog.locator('iframe.doc-frame')).toHaveAttribute('src', /^app:\/\/document\//);
  const paper = office.dialog.frameLocator('iframe.doc-frame');
  await expect(paper.locator('h1')).toHaveText('Quotation');
  await expect(paper.locator('body')).toContainText('This is a quotation, not an invoice. The equipment is reserved only when the booking is confirmed.');
  await expect(paper.locator('body')).toContainText('Discount 10%');
  await expect(office.dialog.getByRole('button', { name: 'Print' })).toBeVisible();
  await office.shot('quotation');
  expect((await office.call('invoices:list', { view: 'all', pageSize: 100 })).rows.filter((row) => row.bookingId === id)).toHaveLength(0);
});

test('the list of problems follows the typing and goes away with the last one', async ({ office }) => {
  const { main } = office;
  await office.go('/bookings/new');
  await step(office, 'Price & review');
  await main.getByRole('button', { name: 'Confirm booking' }).click();
  const problems = main.getByRole('alert').filter({ hasText: 'Booking not confirmed.' });
  await expect(problems).toContainText('Customer is missing.');
  await problems.getByRole('button', { name: /Event name is missing/ }).click();
  await expect(main.getByLabel('Event name or type')).toBeFocused();
  await fillEvent(office, { name: 'Small party' });
  await expect(problems).not.toContainText('Customer is missing.');
  await expect(problems).toContainText('Fix 1 thing');
  await step(office, 'Equipment');
  await addEquipment(office, 'Dessert plate', 10);
  await expect(problems).toHaveCount(0);
  expect((await office.call('bookings:list', { search: 'Small party' })).rows).toEqual([]);
});

test('a shortage stops the confirmation until staff change it or accept it with a reason (Q9, PC-19)', async ({ office }) => {
  const { page, main } = office;
  await office.go('/bookings/new');
  await fillEvent(office, { name: 'Big wedding' });
  await step(office, 'Equipment');
  await addEquipment(office, 'Dessert plate', 5000);
  await expect(main.getByText(/^Short by/)).toBeVisible();
  await office.shot('short');
  expect(await office.cutOffAmounts()).toEqual([]);
  await step(office, 'Price & review');
  await main.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(office.dialog).toContainText('Not enough stock for 1 item');
  await office.shot('shortage');
  const id = await idOf(page);
  expect((await office.call('bookings:get', { id })).status).toBe('draft');

  await office.dialog.getByRole('button', { name: 'Change quantity' }).click();
  await expect(main.getByLabel('Quantity of Dessert plate')).toBeFocused();
  await step(office, 'Price & review');
  await main.getByRole('button', { name: 'Confirm booking' }).click();
  await office.dialog.getByRole('button', { name: 'Confirm anyway...' }).click();
  await office.dialog.getByRole('button', { name: 'Confirm with shortage' }).click();
  await expect(office.dialog).toContainText('Reason is missing.');
  await office.dialog.getByLabel('Reason').fill('Renting the rest from another company');
  await office.dialog.getByRole('button', { name: 'Confirm with shortage' }).click();
  await expect(office.toast).toContainText('confirmed with a shortage');
  await expect(main).toContainText('Renting the rest from another company');
  expect((await office.call('bookings:get', { id })).status).toBe('confirmed');
});

test('leaving a half typed booking asks first', async ({ office }) => {
  await office.go('/bookings/new');
  await office.main.getByLabel('Event name or type').fill('Not finished');
  await office.page.getByRole('link', { name: 'Customers' }).click();
  await expect(office.dialog).toContainText(/discard|without saving/i);
  await office.shot('leave');
});
