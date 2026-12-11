import { formatMoney } from '../../src/shared/money.js';
import { expect, test } from './support/office.js';

/** A booking waiting to be sent out whose first two lines have plenty in the store. */
async function waiting(office, name) {
  const { rows } = await office.call('rentals:dispatchBoard', { view: 'all', pageSize: 100 });
  for (const row of rows) {
    const sheet = await office.call('rentals:worksheet', { bookingId: row.bookingId });
    if (sheet.lines.some((line) => line.nameEn === name)) return sheet;
  }
  throw new Error(`no booking with ${name} to send`);
}
const quantityOf = (office, text) => office.main.getByLabel(text);
const lineOf = (sheet, name) => sheet.lines.find((line) => line.nameEn === name);
const save = (office, name) => office.main.getByRole('button', { name }).click();

test('equipment goes out in two trips, and more than is left is refused with the typed number kept (I-07, RL-01)', async ({ office }) => {
  const sheet = await waiting(office, 'Banquet chair');
  const id = sheet.booking.id;
  const chair = lineOf(sheet, 'Banquet chair');
  await office.go(`/rentals/dispatch/${id}`);
  await office.shot('dispatch-empty');
  await save(office, 'Send out these items');
  await expect(office.main).toContainText('Enter a quantity for at least one item.');

  await quantityOf(office, 'Sending now: Banquet chair').fill('100');
  await save(office, 'Send out these items');
  await expect(office.toast).toContainText('saved: 100 units sent out');
  let after = await office.call('rentals:worksheet', { bookingId: id });
  expect(lineOf(after, 'Banquet chair').dispatchedQty).toBe(100);
  expect(after.trips.dispatches).toHaveLength(1);

  const over = quantityOf(office, 'Sending now: Banquet chair');
  await over.fill(String(chair.quantity));
  await save(office, 'Send out these items');
  await expect(office.main).toContainText(`Only ${chair.quantity - 100} are still to send`);
  await expect(over).toHaveValue(String(chair.quantity));
  expect((await office.call('rentals:worksheet', { bookingId: id })).trips.dispatches).toHaveLength(1);

  await office.main.getByRole('button', { name: 'Send everything that is left' }).click();
  await office.shot('dispatch-filled');
  await save(office, 'Send out these items');
  await expect(office.main).toContainText('Everything has been sent out');
  after = await office.call('rentals:worksheet', { bookingId: id });
  expect(after.trips.dispatches).toHaveLength(2);
  expect(after.booking.remainingQty).toBe(0);
  expect(after.booking.outQty).toBe(after.booking.dispatchedQty);
  expect(await office.cutOffAmounts()).toEqual([]);
  expect(await office.scrollsSideways()).toBe(false);
});

test('more than is in the store is refused beside the line, and the store never goes below zero (I-07)', async ({ office }) => {
  const sheet = await waiting(office, 'Gas cooker (2 burners)');
  const line = lineOf(sheet, 'Gas cooker (2 burners)');
  await office.call('items:adjustStock', { requestId: crypto.randomUUID(), itemId: line.itemId, type: 'count_decrease', quantity: line.onHandQty - 1, reason: 'Test: two are away for repair' });
  await office.go(`/rentals/dispatch/${sheet.booking.id}`);
  await expect(office.main).toContainText('Not enough');
  const input = quantityOf(office, 'Sending now: Gas cooker (2 burners)');
  await input.fill(String(line.remainingQty));
  await save(office, 'Send out these items');
  await expect(office.main).toContainText('Only 1 are in the store');
  await expect(input).toHaveValue(String(line.remainingQty));
  const after = await office.call('rentals:worksheet', { bookingId: sheet.booking.id });
  expect(lineOf(after, 'Gas cooker (2 burners)')).toMatchObject({ dispatchedQty: 0, onHandQty: 1 });
});

async function outNow(office) {
  const { rows } = await office.call('rentals:returnBoard', { view: 'all', pageSize: 100 });
  for (const row of rows) {
    const sheet = await office.call('rentals:worksheet', { bookingId: row.bookingId });
    const big = sheet.lines.find((line) => line.outQty >= 5 && line.currentReplacementPriceCents !== null);
    if (big && sheet.lines.every((line) => line.missingQty === 0)) return { sheet, big };
  }
  throw new Error('no booking with equipment out');
}

test('two collections, then missing and damaged units are charged once each (Q12-Q14, I-08 to I-11, F-11)', async ({ office }) => {
  const { sheet, big } = await outNow(office);
  const id = sheet.booking.id;
  const label = (kind) => `${kind}: ${big.nameEn}`;
  await office.go(`/rentals/returns/${id}`);
  await office.shot('collect-empty');
  await save(office, 'Record collection');
  await expect(office.main).toContainText('Enter what came back for at least one item.');

  await quantityOf(office, label('Good')).fill(String(big.outQty + 3));
  await save(office, 'Record collection');
  await expect(office.main).toContainText(`Only ${big.outQty} are still out`);
  await expect(quantityOf(office, label('Good'))).toHaveValue(String(big.outQty + 3));

  await quantityOf(office, label('Good')).fill('2');
  await save(office, 'Record collection');
  await expect(office.toast).toContainText('Collection saved');
  expect((await office.call('rentals:worksheet', { bookingId: id })).trips.returns).toHaveLength(1);

  await office.main.getByLabel('This is the last collection', { exact: false }).check();
  await expect(office.main.getByLabel('Return or pay by')).toBeVisible();
  await quantityOf(office, label('Good')).fill('1');
  await quantityOf(office, label('Damaged')).fill('1');
  await office.shot('collect-last');
  await save(office, 'Record collection');
  await expect(office.main).toContainText('missing');
  const done = await office.call('rentals:worksheet', { bookingId: id });
  expect(done.trips.returns).toHaveLength(2);
  const losses = (await office.call('rentals:losses', { view: 'all', search: sheet.booking.ref, pageSize: 50 })).rows;
  const damaged = losses.find((loss) => loss.type === 'damaged');
  const missing = losses.find((loss) => loss.type === 'missing' && loss.bookingItemId === big.id);
  expect([damaged.quantity, damaged.chargeStatus, missing.quantity]).toEqual([1, 'pending', big.outQty - 4]);

  await office.go(`/rentals/losses?view=missing&search=${sheet.booking.ref}`);
  await expect(office.main.getByRole('tab', { name: /^Missing/ })).toHaveAttribute('aria-selected', 'true');
  await office.shot('losses-missing');
  expect(await office.cutOffAmounts()).toEqual([]);
  await office.main.getByRole('button', { name: `Actions for ${missing.ref}` }).click();
  await office.page.getByRole('menuitem', { name: 'Confirm lost and charge' }).click();
  await office.dialog.getByRole('button', { name: 'Confirm lost and charge' }).click();
  await expect(office.dialog).toContainText('Reason is missing');
  await expect(office.dialog).toContainText(`${missing.quantity} x`);
  await office.dialog.getByLabel('Reason').fill('Customer says they were left at the hall');
  await office.dialog.getByRole('button', { name: 'Confirm lost and charge' }).click();
  await expect(office.toast).toContainText('confirmed lost and charged');
  const lost = (await office.call('rentals:losses', { view: 'all', search: sheet.booking.ref, pageSize: 50 })).rows.find((loss) => loss.type === 'lost');
  expect(lost.chargeStatus).toBe('charged');
  const booked = await office.call('bookings:get', { id });
  const charges = booked.adjustments.filter((entry) => entry.type === 'replacement_charge');
  expect(charges).toHaveLength(1);

  await office.go(`/rentals/losses?view=open&search=${sheet.booking.ref}`);
  await office.main.getByRole('button', { name: `Actions for ${damaged.ref}` }).click();
  await office.page.getByRole('menuitem', { name: 'Confirm charge' }).click();
  await office.dialog.getByRole('button', { name: 'Confirm charge' }).click();
  await expect(office.toast).toContainText('Charge added');
  await office.main.getByRole('button', { name: `Actions for ${damaged.ref}` }).click().catch(() => {});
  const again = await office.call('bookings:get', { id });
  expect(again.adjustments.filter((entry) => entry.type === 'replacement_charge')).toHaveLength(2);
  await office.page.keyboard.press('Escape');
  await expect(office.page.getByRole('menuitem', { name: 'Confirm charge' })).toHaveCount(0);

  // A unit found again gets a credit, and the charge stays.
  await office.go(`/rentals/losses?view=settled&search=${sheet.booking.ref}`);
  await office.main.getByRole('button', { name: `Actions for ${lost.ref}` }).click();
  await office.page.getByRole('menuitem', { name: 'Item found' }).click();
  await office.dialog.getByLabel('Found in good condition').fill('1');
  await office.dialog.getByLabel('Reason').fill('Found in the kitchen');
  await office.dialog.getByRole('button', { name: 'Record found' }).click();
  await expect(office.toast).toContainText('A credit of');
  const last = await office.call('bookings:get', { id });
  expect(last.adjustments.filter((entry) => entry.type === 'recovery_credit')).toHaveLength(1);
  expect(last.adjustments.filter((entry) => entry.type === 'replacement_charge')).toHaveLength(2);

  // A charge that was too high is reduced beside it, and stays in the records (F-06).
  const damageCharge = last.adjustments.find((entry) => entry.type === 'replacement_charge' && entry.lossRef === damaged.ref);
  await office.go(`/bookings/${id}?tab=money`);
  await office.main.getByRole('button', { name: `Reduce charge ${damageCharge.ref}` }).click();
  await office.dialog.getByLabel('Reduce by').fill('100');
  await office.dialog.getByLabel('Reason').fill('Only a small scratch');
  await office.shot('money-reduce-charge');
  await office.dialog.getByRole('button', { name: 'Reduce charge' }).click();
  await expect(office.toast).toContainText(`${damageCharge.ref} reduced`);
  await expect(office.main).toContainText(`Charge reduced: ${damageCharge.ref}`);
  await office.shot('money-charge-reduced');
  const reduced = await office.call('bookings:get', { id });
  expect(reduced.adjustments.find((entry) => entry.type === 'charge_credit')).toMatchObject({ creditsRef: damageCharge.ref, amountCents: 10_000 });
  expect(reduced.outstandingCents).toBe(last.outstandingCents - 10_000);
});

test('the dispatch note of a trip can be previewed from the trip list', async ({ office }) => {
  const sheet = await waiting(office, 'Banquet chair');
  await office.go(`/rentals/dispatch/${sheet.booking.id}`);
  await quantityOf(office, 'Sending now: Banquet chair').fill('10');
  await save(office, 'Send out these items');
  await expect(office.main).toContainText('saved.');
  await office.main.getByText(/^Trips so far/).click();
  await office.main.getByRole('button', { name: /^Actions for DSP|^Actions for/ }).first().click();
  await office.page.getByRole('menuitem', { name: 'Print dispatch note' }).click();
  await expect(office.dialog.locator('iframe')).toHaveAttribute('src', /^app:\/\/document\//);
  await expect(office.dialog.getByRole('button', { name: 'Print' })).toBeVisible();
  await office.shot('dispatch-note');
});

test('every page of this group fits at both office sizes', async ({ office }) => {
  const { rows } = await office.call('rentals:returnBoard', { view: 'all', pageSize: 5 });
  const addresses = ['/rentals/dispatch', '/rentals/returns', '/rentals/returns?view=overdue', '/rentals/losses', '/rentals/losses?view=open', `/rentals/returns/${rows[0].bookingId}`];
  for (const size of [{ width: 1366, height: 728 }, { width: 1920, height: 1000 }, { width: 1092, height: 552 }]) {
    await office.resize(size);
    for (const address of addresses) {
      await office.go(address);
      expect(await office.cutOffAmounts(), `${address} ${size.width}`).toEqual([]);
      expect(await office.scrollsSideways(), `${address} ${size.width}`).toBe(false);
      if (size.width !== 1092) await office.shot(`${address.replace(/[^a-z0-9]+/gi, '-')}-${size.width}`);
    }
  }
});

test('PC-31: once equipment is sent, cancelling may carry the agreed charge; before, no charge is offered', async ({ office }) => {
  const { rows } = await office.call('rentals:dispatchBoard', { view: 'all', pageSize: 100 });
  let booking = null;
  for (const row of rows) {
    const candidate = await office.call('bookings:get', { id: row.bookingId });
    const chairs = candidate.rentals.find((line) => line.nameEn === 'Banquet chair');
    if (chairs && candidate.dispatchedQty === 0 && !candidate.actions.cancelWithCharge) { booking = candidate; break; }
  }
  expect(booking, 'a booking with chairs, nothing sent and no food started').not.toBeNull();
  const openCancel = async () => {
    await office.go(`/bookings/${booking.id}`);
    await office.page.getByRole('button', { name: 'More' }).click();
    await office.page.getByRole('menuitem', { name: 'Cancel booking' }).click();
    return office.dialog;
  };

  let dialog = await openCancel();
  await expect(dialog).toContainText('No charge is possible');
  await expect(dialog.getByLabel('Cancellation charge')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Keep booking' }).click();

  await office.go(`/rentals/dispatch/${booking.id}`);
  await quantityOf(office, 'Sending now: Banquet chair').fill('10');
  await save(office, 'Send out these items');
  await expect(office.toast).toContainText('10 units sent out');

  const { outstandingIfCancelledCents: base } = await office.call('bookings:get', { id: booking.id });
  dialog = await openCancel();
  await expect(dialog).not.toContainText('No charge is possible');
  await dialog.getByLabel('Reason').fill('Customer called off the event');
  await dialog.getByLabel('Cancellation charge').fill('2500');
  // F-08: the window starts from the main process's balance once cancelled and adds only the typed charge.
  const owed = base + 250_000;
  const sentence = owed > 0 ? `Customer owes ${formatMoney(owed)}` : owed < 0 ? `In credit ${formatMoney(-owed)}` : 'nothing to pay';
  await expect(dialog).toContainText(`After cancelling: ${sentence}`);
  await office.shot('cancel-with-charge');
  await dialog.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(office.toast).toContainText(`${booking.ref} cancelled.`);
  const after = await office.call('bookings:get', { id: booking.id });
  expect([after.status, after.cancellationCents, after.outQty, after.outstandingCents]).toEqual(['cancelled', 250_000, 10, owed]);
});
