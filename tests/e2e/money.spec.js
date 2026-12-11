import { expect, test } from './support/office.js';

const owing = async (office) => {
  const { rows } = await office.call('bookings:list', { view: 'owes' });
  return rows.find((row) => row.status === 'confirmed' && row.receivedCents === 0 && row.outstandingCents > 500_000);
};

async function openPayment(office, id) {
  await office.go(`/bookings/${id}?tab=money`);
  await office.page.getByRole('button', { name: 'Record payment' }).first().click();
}

test('part of the price is paid by cheque, and the cheque is returned (Q18, Q19, F-04)', async ({ office }) => {
  const booking = await owing(office);
  const { dialog } = office;
  await openPayment(office, booking.id);
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(dialog).toContainText('Amount is missing.');
  await dialog.getByLabel('Amount received').fill('1500.50');
  await dialog.getByLabel('Cheque', { exact: true }).check();
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(dialog).toContainText('Cheque number is missing.');
  await dialog.getByLabel('Cheque number').fill('001122');
  await dialog.getByLabel('Bank', { exact: true }).fill('Test Bank');
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(office.toast).toContainText('1,500.50');
  expect((await office.call('bookings:get', { id: booking.id })).outstandingCents).toBe(booking.outstandingCents - 150_050);

  await office.main.getByRole('button', { name: /^Actions for PAY/ }).click();
  await office.page.getByRole('menuitem', { name: 'Reverse payment' }).click();
  await office.dialog.getByLabel('Reason').fill('The bank returned the cheque');
  await office.dialog.getByRole('button', { name: 'Reverse payment' }).click();
  await expect(office.main).toContainText(/Reversed by PAY/);
  const after = await office.call('bookings:get', { id: booking.id });
  expect([after.outstandingCents, after.payments.length]).toEqual([booking.outstandingCents, 2]);
  await office.shot('reversed');
});

test('more than the customer owes needs a tick (F-08)', async ({ office }) => {
  const booking = await owing(office);
  const { dialog } = office;
  await openPayment(office, booking.id);
  await dialog.getByLabel('Amount received').fill(String(booking.outstandingCents / 100 + 500));
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(dialog).toContainText('Tick the box to keep the extra as credit');
  await dialog.getByLabel(/Keep the extra/).check();
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(office.main).toContainText(/In credit LKR\s500\.00/);
  expect((await office.call('bookings:get', { id: booking.id })).outstandingCents).toBe(-50_000);
});

test('the parts of the price are shown once, and every amount is complete', async ({ office }) => {
  const { rows } = await office.call('bookings:list', { pageSize: 100 });
  const found = rows.find((row) => row.replacementCents > 0);
  await office.go(`/bookings/${found.id}?tab=money`);
  await expect(office.main).toContainText('Replacement charges');
  await expect(office.main).not.toContainText('Added charges');
  for (const address of ['/bookings', '/payments', '/customers', `/customers/${found.customerId}`, `/bookings/${found.id}`]) {
    await office.go(address);
    expect(await office.cutOffAmounts(), address).toEqual([]);
    expect(await office.scrollsSideways(), address).toBe(false);
  }
});

test('the payments footer names its figures and says which dates they cover (A2)', async ({ office }) => {
  await office.go('/payments');
  const footer = office.main.locator('tfoot');
  await expect(footer).toContainText('All dates');
  await expect(footer).toContainText('Payments received');
  await expect(footer).toContainText('Refunds paid');
  await expect(footer).toContainText('Net received');
  const { rows } = await office.call('payments:list', { type: 'payments', pageSize: 1 });
  await office.go(`/payments?from=${rows[0].entryDate}&to=${rows[0].entryDate}`);
  await expect(office.main.locator('tfoot')).toContainText(/\d{1,2} [A-Z][a-z]{2} \d{4}/);
  await expect(office.main.locator('tfoot')).not.toContainText('All dates');
});
