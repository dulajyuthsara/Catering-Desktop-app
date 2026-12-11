import { formatMoney } from '../../src/shared/money.js';
import { expect, test } from './support/office.js';

/** Equipment sets (ADR 0011, PC-32), on the invented records of the dev seed. */

const idOf = (page) => page.evaluate(() => Number(/bookings\/(\d+)/.exec(window.location.hash)?.[1]));

test('PC-32: the owner makes a set with its own price', async ({ office }) => {
  const { main } = office;
  await office.go('/items/sets');
  await expect(main.getByRole('table', { name: 'Equipment sets' })).toContainText('Set 1: Buffet for 50');
  await office.page.getByRole('button', { name: 'Add set' }).first().click();
  const dialog = office.dialog;
  await dialog.getByRole('button', { name: 'Save set' }).click();
  await expect(dialog).toContainText('Add at least one rental item to the set.');
  await dialog.getByLabel('Set name').fill('Set 3: Garden party');
  await dialog.getByLabel('Price of one set, per event').fill('2500');
  await office.pick('Add rental item to the set', 'Banquet chair', { within: dialog });
  await dialog.getByLabel('Number of Banquet chair').fill('20');
  await office.pick('Add rental item to the set', 'Pedestal fan', { within: dialog });
  await dialog.getByLabel('Number of Pedestal fan').fill('2');
  await expect(dialog).toContainText(`The same items rented one by one: ${formatMoney(20 * 6_000 + 2 * 60_000)}.`);
  await office.shot('set-dialog');
  await dialog.getByRole('button', { name: 'Save set' }).click();
  await expect(office.toast).toContainText('Set 3: Garden party saved.');

  const sets = await office.call('equipmentSets:list', { search: 'Garden' });
  expect(sets.map((set) => [set.nameEn, set.priceCents, set.unitCount])).toEqual([['Set 3: Garden party', 250_000, 22]]);
  await expect(main.getByRole('table', { name: 'Equipment sets' })).toContainText(formatMoney(250_000));
  expect(await office.cutOffAmounts()).toEqual([]);
});

test('PC-32: a set is added to a booking, priced as one line, and its units are set aside per item', async ({ office }) => {
  const { page, main } = office;
  await office.go('/bookings/new');
  await office.pick('Customer', 'Amal Perera');
  await main.getByLabel('Event name or type').fill('Garden wedding');
  await main.getByLabel('Event date').fill('2031-04-12');
  await main.getByLabel('Time needed').fill('10:00');
  await main.getByRole('button', { name: /Equipment/ }).first().click();
  await office.pick('Add equipment set', 'Set 1: Buffet for 50');
  await main.getByLabel('Number of Set 1: Buffet for 50').fill('2');
  await office.pick('Add rental item', 'Banquet chair');
  await main.getByLabel('Quantity of Banquet chair').fill('5');
  const sets = main.getByRole('table', { name: 'Equipment sets on this booking' });
  await expect(sets).toContainText(formatMoney(960_000));
  await expect(sets).toContainText('50 Banquet chair');
  await expect(sets.getByText('Enough', { exact: true })).toBeVisible();
  await office.shot('set-on-booking');
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);

  await main.getByRole('button', { name: 'Next: Price & review' }).click();
  await expect(main.getByRole('table', { name: 'Equipment sets' })).toContainText(formatMoney(480_000));
  await main.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(office.toast).toContainText('confirmed. Stock is now set aside for it.');

  const booking = await office.call('bookings:get', { id: await idOf(page) });
  const chairs = booking.rentals.find((line) => line.nameEn === 'Banquet chair');
  expect([booking.sets[0].quantity, booking.sets[0].unitPriceCents, chairs.quantity, chairs.setQty]).toEqual([2, 480_000, 105, 100]);
  expect(booking.rentalTotalCents).toBe(960_000 + 5 * 6_000);
  await expect(main.getByRole('table', { name: 'Equipment sets' })).toContainText('Set 1: Buffet for 50');
  await expect(main.getByRole('table', { name: 'Equipment', exact: true })).toContainText('100 in sets');
  await office.shot('booking-with-set');
});
