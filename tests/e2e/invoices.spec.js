import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from './support/office.js';

const ready = async (office, skip = 0) => (await office.call('bookings:list', { view: 'ready', pageSize: 50 })).rows.filter((row) => row.status === 'confirmed' || row.status === 'completed')[skip];
const heading = (office) => office.page.getByRole('heading', { level: 1 });

async function issue(office, booking) {
  await office.go(`/invoices/preview/${booking.id}`);
  await expect(office.main).toContainText('This invoice has no number yet');
  await office.main.getByRole('button', { name: 'Issue invoice' }).click();
  await expect(office.dialog).toContainText('An issued invoice cannot be edited');
  await office.dialog.getByRole('button', { name: 'Issue invoice' }).click();
  await expect(office.main).toContainText('issued.');
  const { rows } = await office.call('invoices:list', { view: 'issued', pageSize: 100 });
  return rows.find((row) => row.bookingId === booking.id);
}

test('a booking is previewed, issued, saved as a PDF, and the issued invoice does not follow the catalogue (Q8, F-04, F-05)', async ({ office }) => {
  const booking = await ready(office);
  await office.go('/invoices');
  await office.main.getByLabel('Search invoices').fill(booking.ref);
  await office.main.getByRole('link', { name: 'Preview invoice' }).first().click();
  await expect(heading(office)).toContainText(booking.ref);
  await expect(office.page.locator('iframe.doc-frame')).toHaveAttribute('src', /^app:\/\/document\//);
  await office.shot('preview');
  expect((await office.call('invoices:list', { view: 'all', pageSize: 100 })).rows.filter((row) => row.bookingId === booking.id)).toHaveLength(0);

  const invoice = await issue(office, booking);
  expect(invoice).toMatchObject({ kind: 'standard', isVoid: false });
  await expect(office.main).toContainText('An invoice is not a payment');
  await office.shot('invoice');
  expect(await office.cutOffAmounts()).toEqual([]);

  const file = path.join(tmpdir(), `lakshitha-test-${Date.now()}.pdf`);
  await office.answerFileWindows(file);
  await office.page.getByRole('button', { name: 'Save as PDF' }).click();
  await expect(office.toast).toContainText('Show in folder');
  expect(readFileSync(file).subarray(0, 4).toString()).toBe('%PDF');

  // The catalogue price doubles. The issued invoice and its stored text stay as they were.
  const before = await office.call('invoices:get', { id: invoice.id });
  const full = await office.call('bookings:get', { id: booking.id });
  const item = await office.call('items:get', { id: full.rentals[0].itemId });
  await office.call('items:update', {
    id: item.id, version: item.version, code: item.code, nameEn: item.nameEn, nameSi: item.nameSi, categoryId: item.categoryId,
    description: item.description, rentalPriceCents: item.rentalPriceCents * 2 + 100, replacementPriceCents: item.replacementPriceCents, lowStockThreshold: item.lowStockThreshold,
  });
  const after = await office.call('invoices:get', { id: invoice.id });
  expect([after.totalCents, after.isIntact]).toEqual([before.totalCents, true]);
  expect(JSON.stringify(after.snapshot)).toBe(JSON.stringify(before.snapshot));
});

test('an issued invoice is revised with a reason, and the old one stays void (F-03, F-04)', async ({ office }) => {
  const invoice = await issue(office, await ready(office));
  await office.page.getByRole('button', { name: 'More' }).click();
  await office.page.getByRole('menuitem', { name: 'Revise invoice' }).click();
  await expect(office.main).toContainText(`It would replace ${invoice.number}`);
  await office.main.getByRole('button', { name: /^Void INV-\d+ and issue a new one/ }).click();
  await office.dialog.getByRole('button', { name: 'Void and reissue' }).click();
  await expect(office.dialog).toContainText('Reason is missing');
  await office.dialog.getByLabel('Reason').fill('The quantity of chairs was wrong');
  await office.dialog.getByRole('button', { name: 'Void and reissue' }).click();
  await expect(office.main).toContainText('issued.');
  const all = (await office.call('invoices:list', { view: 'all', pageSize: 100 })).rows.filter((row) => row.bookingId === invoice.bookingId);
  expect(all.filter((row) => row.isVoid).map((row) => row.number)).toEqual([invoice.number]);
  expect(all.filter((row) => !row.isVoid)).toHaveLength(1);
  expect(all.find((row) => !row.isVoid).number).not.toBe(invoice.number);
});

test('an invoice is voided with a reason, from the list, and shows under Void (F-04)', async ({ office }) => {
  const invoice = await issue(office, await ready(office, 1));
  await office.go('/invoices?view=issued');
  await office.main.getByLabel('Search invoices').fill(invoice.number);
  await office.main.getByRole('button', { name: `Actions for ${invoice.number}` }).click();
  await office.page.getByRole('menuitem', { name: 'Void invoice' }).click();
  await office.dialog.getByRole('button', { name: 'Void invoice' }).click();
  await expect(office.dialog).toContainText('Reason is missing');
  await office.dialog.getByLabel('Reason').fill('Wrong customer');
  await office.dialog.getByRole('button', { name: 'Void invoice' }).click();
  await expect(office.toast).toContainText(`${invoice.number} is void`);
  expect((await office.call('invoices:get', { id: invoice.id })).voidReason).toBe('Wrong customer');
  await office.main.getByRole('tab', { name: /^Void/ }).click();
  await expect(office.main).toContainText('Wrong customer');
  await office.shot('void-list');
  await office.go(`/invoices/${invoice.id}`);
  await expect(office.main).toContainText(`${invoice.number} is void`);
  await expect(office.page.getByRole('button', { name: 'More' })).toHaveCount(0);
});

test('a supplementary invoice with nothing new to bill is explained, not issued', async ({ office }) => {
  const invoice = await issue(office, await ready(office));
  await office.go(`/invoices/preview/${invoice.bookingId}?supplements=${invoice.id}`);
  await expect(office.main).toContainText('nothing to charge');
  expect((await office.call('invoices:list', { view: 'all', pageSize: 100 })).rows.filter((row) => row.bookingId === invoice.bookingId)).toHaveLength(1);
});

test('the invoice pages fit at both office sizes', async ({ office }) => {
  const booking = await ready(office);
  const issued = (await office.call('invoices:list', { view: 'issued', pageSize: 1 })).rows[0];
  const addresses = ['/invoices', '/invoices?view=issued', '/invoices?view=void', `/invoices/${issued.id}`, `/invoices/preview/${booking.id}`, `/invoices/preview/${issued.bookingId}?replaces=${issued.id}`];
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
