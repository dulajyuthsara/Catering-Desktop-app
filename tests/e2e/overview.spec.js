/** The dashboard, calendar, accounting, reports and activity log in the real window. */
import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from './support/office.js';

/** 1234500 -> "12,345.00", written here again so that the test does not trust the program's own formatter. */
const amount = (cents) => `${Math.floor(cents / 100).toLocaleString('en-US')}.${String(cents % 100).padStart(2, '0')}`;
const tile = (office, label) => office.main.locator('.tile').filter({ hasText: label });

test('the dashboard shows the same figures as the reports, and each tile opens its list (F-08)', async ({ office }) => {
  await office.go('/dashboard');
  const { main } = office;
  const owing = await office.call('reports:run', { key: 'customers-owe' });
  await expect(tile(office, 'Customers owe')).toContainText(amount(owing.totals.outstandingCents));
  const { cash } = await office.call('reports:monthlySummary', {});
  await expect(tile(office, 'Income this month')).toContainText(amount(cash.receivedCents));
  await expect(tile(office, 'Expenses this month')).toContainText(amount(cash.expensesCents));
  for (const title of ['Needs attention', 'Today and coming up', 'Customers who owe money', 'Recent activity', 'Income and expenses']) {
    await expect(main.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
  await expect(main).not.toContainText('Could not load');
  expect(await office.scrollsSideways()).toBe(false);

  await tile(office, 'Confirmed bookings').click();
  const { total } = await office.call('bookings:list', { view: 'confirmed' });
  await expect(main).toContainText(`${total} bookings`);
  await expect(office.page).toHaveURL(/view=confirmed/);
});

test('a chart can be read with the keyboard and as a table', async ({ office }) => {
  await office.go('/dashboard');
  const chart = office.main.locator('.panel--chart').filter({ hasText: 'Income and expenses' }).first();
  await chart.getByRole('button', { name: /table/i }).focus();
  await office.page.keyboard.press('Enter');
  await expect(chart.getByRole('table')).toBeVisible();
  await expect(chart.getByRole('columnheader', { name: 'Income' })).toBeVisible();
});

test('a menu counter is read out after the name, not glued to it', async ({ office }) => {
  await office.go('/dashboard');
  const { returns, overdue } = await office.call('dashboard:badges', {});
  expect(returns, 'the invented records have equipment to collect').toBeGreaterThan(0);
  const link = office.page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Collect back', exact: true });
  await expect(link).toHaveAccessibleName('Collect back');
  await expect(link).toHaveAccessibleDescription(overdue > 0 ? `${returns} to collect, ${overdue} overdue` : `${returns} to collect`);
  await expect(link.locator('.nav-badge')).toHaveText(String(returns));
});

test('the calendar opens a day with phone numbers, also without a mouse (Q12)', async ({ office }) => {
  const { main, page } = office;
  const entries = await office.call('bookings:calendar', { from: '2026-01-01', to: '2030-12-31' });
  const upcoming = entries.find((entry) => entry.kind === 'event' && entry.status === 'confirmed');
  await office.go('/calendar');
  const today = main.locator('.cal__day.is-today');
  await expect(today).toHaveCount(1);

  await today.focus();
  const date = () => page.evaluate(() => document.activeElement.dataset.date);
  const start = await date();
  const later = (days) => new Date(Date.parse(start) + days * 86_400_000).toISOString().slice(0, 10);
  await page.keyboard.press('ArrowRight');
  expect(await date()).toBe(later(1));
  await page.keyboard.press('ArrowDown');
  await expect.poll(date).toBe(later(8));

  // Forward to the month of a confirmed event, then open that day.
  for (let month = 0; month < 24 && (await main.locator(`[data-date="${upcoming.date}"]:not(.is-outside)`).count()) === 0; month += 1) {
    await main.getByRole('button', { name: upcoming.date < start ? 'Previous month' : 'Next month' }).click();
    await page.waitForTimeout(150);
  }
  await main.locator(`[data-date="${upcoming.date}"] .cal__number`).click();
  await expect(office.dialog).toContainText(upcoming.eventName);
  await expect(office.dialog).toContainText(upcoming.customerPhone);
  await office.dialog.getByRole('link', { name: `Open ${upcoming.ref}` }).first().click();
  await expect(page).toHaveURL(new RegExp(`bookings/${upcoming.bookingId}`));
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('every report opens, fits its frame and keeps its amounts whole (Q25)', async ({ office }) => {
  const reports = (await office.call('reports:list')).filter((report) => report.group === 'reports');
  expect(reports).toHaveLength(12);
  for (const report of reports) {
    await office.go('/dashboard');
    await office.go(`/reports?report=${report.key}`);
    await expect(office.main.getByRole('heading', { name: report.title, exact: true })).toBeVisible();
    await expect(office.main, report.key).not.toContainText('Could not load');
    expect(await office.cutOffAmounts(), report.key).toEqual([]);
    expect(await office.scrollsSideways(), report.key).toBe(false);
  }
});

test('the screen, Excel and PDF of a filtered report agree (Q25, R-4)', async ({ office }) => {
  const { main } = office;
  await office.go('/reports?report=bookings');
  await main.getByLabel('Period: from').fill('2026-01-01');
  await main.getByLabel('Period: from').press('Tab');
  await main.getByLabel('Booking status').selectOption('completed');
  const filters = { to: await main.getByLabel('Period: until').evaluate((input) => new Date(`${input.value} UTC`).toISOString().slice(0, 10)), from: '2026-01-01', bookingStatus: 'completed' };
  const report = await office.call('reports:run', { key: 'bookings', filters });
  expect(report.rowCount).toBeGreaterThan(50);
  await expect(main).toContainText(`${report.rowCount} rows`);
  const footer = main.locator('tfoot');
  await expect(footer).toContainText(amount(report.totals.billableCents));
  await expect(footer).toContainText(amount(report.totals.receivedCents));

  const excel = path.join(office.folder, '..', `${path.basename(office.folder)}.xlsx`);
  await office.answerFileWindows(excel);
  await main.page().getByRole('button', { name: 'Export to Excel' }).click();
  await expect(office.toast).toContainText('.xlsx');
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(excel);
  const values = [];
  book.worksheets[0].lastRow.worksheet.eachRow((row) => values.push(row.values));
  const total = values.find((row) => row.includes('Total'));
  expect(total).toContain(report.totals.billableCents / 100);

  const pdf = excel.replace('.xlsx', '.pdf');
  await office.answerFileWindows(pdf);
  await main.page().getByRole('button', { name: 'Save as PDF' }).click();
  await expect(office.toast).toContainText('.pdf', { timeout: 20_000 });
  expect(readFileSync(pdf).subarray(0, 5).toString()).toBe('%PDF-');

  await office.answerFileWindows(null);
  await main.page().getByRole('button', { name: 'Export to Excel' }).click();
  await office.page.waitForTimeout(400);
  await expect(main.locator('.banner--danger')).toHaveCount(0);
});

test('rows can be sorted, and the total stays the same', async ({ office }) => {
  const { main } = office;
  await office.go('/accounting?tab=customers-owe');
  const firstOwed = () => main.locator('tbody tr:not(.table__section)').first().locator('td').nth(6).innerText();
  const before = await main.locator('tfoot').innerText();
  const { sections } = await office.call('reports:run', { key: 'customers-owe' });
  const owed = sections[0].rows.map((row) => row.outstandingCents);
  const sorter = main.getByRole('button', { name: 'Customer owes' });
  await sorter.click();
  expect(await firstOwed()).toBe(amount(Math.min(...owed)));
  await sorter.click();
  expect(await firstOwed()).toBe(amount(Math.max(...owed)));
  expect(await main.locator('tfoot').innerText()).toBe(before);
});

test('accounting keeps cash apart from invoices and estimates (Q25, F-09, F-10)', async ({ office }) => {
  const { main } = office;
  await office.go('/accounting');
  await expect(main).toContainText('not an audited profit and loss statement');
  const { month, cash, invoiced } = await office.call('reports:monthlySummary', {});
  const cashTable = main.getByRole('table', { name: 'Cash', exact: true });
  await expect(cashTable).toContainText(amount(cash.receivedCents));
  await expect(cashTable).not.toContainText('Invoiced');
  await expect(main.getByRole('table', { name: 'Not cash' })).toContainText(amount(invoiced.totalCents));
  await expect(main.getByRole('button', { name: 'Next month' })).toBeDisabled();

  await main.getByRole('button', { name: 'Previous month' }).click();
  const [year, number] = month.split('-').map(Number);
  const previous = number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`;
  const earlier = await office.call('reports:monthlySummary', { month: previous });
  await expect(cashTable).toContainText(amount(earlier.cash.receivedCents));

  for (const tab of ['Income ledger', 'Expense ledger', 'Cash book', 'Customers owe', 'Refunds and reversals']) {
    await main.getByRole('tab', { name: tab }).click();
    await office.page.waitForFunction(() => !document.querySelector('.content [aria-busy="true"]'));
    await expect(main, tab).not.toContainText('Could not load');
    expect(await office.cutOffAmounts(), tab).toEqual([]);
    expect(await office.scrollsSideways(), tab).toBe(false);
  }
});

test('a correction is found in the activity log with its reason (S-03)', async ({ office }) => {
  const { main } = office;
  const { rows } = await office.call('payments:list', { type: 'payments', pageSize: 100 });
  const payment = rows.find((row) => !row.reversedById);
  await office.call('payments:reverse', { requestId: crypto.randomUUID(), paymentId: payment.id, reason: 'Typed <b>twice</b>' });
  await office.go('/activity');
  await main.getByLabel('Overrides and corrections only').check();
  const entry = main.getByRole('row').filter({ hasText: 'Typed <b>twice</b>' });
  await expect(entry).toHaveCount(1);
  await entry.locator('.row-link').click();
  await expect(office.dialog).toContainText('Typed <b>twice</b>');
  await expect(office.dialog).toContainText(`LKR ${amount(payment.amountCents)}`);
  await office.shot('entry');
  await office.dialog.getByRole('link', { name: payment.bookingRef }).click();
  await expect(office.page).toHaveURL(new RegExp(`bookings/${payment.bookingId}`));
});

test('at 1366x768 every menu link except the System ones shows without scrolling the menu (A1)', async ({ office }) => {
  const { page } = office;
  await office.resize({ width: 1366, height: 728 });
  await office.go('/dashboard');
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  const system = menu.getByRole('button', { name: 'System' });
  if ((await system.getAttribute('aria-expanded')) === 'true') await system.click();
  const links = await menu.getByRole('link').evaluateAll((all) => all.filter((link) => link.offsetParent !== null).length);
  // 17 since Equipment sets (PC-32) joined the Equipment group.
  expect(links, 'the 17 links of the groups above System').toBe(17);
  const room = await page.locator('.sidebar__nav').evaluate((nav) => ({ need: nav.scrollHeight, have: nav.clientHeight }));
  expect(room.need, 'the menu needs no scrolling').toBeLessThanOrEqual(room.have + 1);
  // The last visible link is inside the window, and the backup line is one line that still says everything in its title.
  await expect(menu.getByRole('link', { name: 'Reports' })).toBeInViewport();
  const line = page.locator('.backup-line');
  await expect(line).toHaveAttribute('title', /backed up|no backup/i);
  expect(await line.evaluate((element) => element.getBoundingClientRect().height)).toBeLessThan(32);

  // With System open the menu may scroll, and a shadow at the lower edge says so.
  await system.click();
  const scrolls = await page.locator('.sidebar__nav').evaluate((nav) => nav.scrollHeight > nav.clientHeight + 1);
  if (scrolls) expect(await page.locator('.sidebar__nav').evaluate((nav) => getComputedStyle(nav).backgroundImage)).toContain('radial-gradient');
});

test('Collect back opens on the most urgent list, and a link can still name another (A3)', async ({ office }) => {
  const counts = await office.call('rentals:counts');
  await office.go('/rentals/returns');
  const tabs = office.main.getByRole('tab');
  await expect(tabs.nth(0)).toContainText('Overdue');
  await expect(tabs.nth(1)).toContainText('Due today');
  const open = counts.returnOverdue > 0 ? 'Overdue' : counts.returnToday > 0 ? 'Due today' : counts.returnWeek > 0 ? 'Next 7 days' : 'All out';
  await expect(office.main.getByRole('tab', { selected: true })).toContainText(open);
  await office.go('/rentals/returns?view=week');
  await expect(office.main.getByRole('tab', { selected: true })).toContainText('Next 7 days');
});

test('Missing & damaged opens on Missing, or on To decide when nothing is missing (A3)', async ({ office }) => {
  const { losses } = await office.call('rentals:counts');
  await office.go('/rentals/losses');
  await expect(office.main.getByRole('tab', { selected: true })).toContainText(losses.missing > 0 || losses.open === 0 ? 'Missing' : 'To decide');
});

test('a count of one is not plural, in a list and in a unit (A7)', async ({ office }) => {
  const { rows } = await office.call('payments:list', { type: 'payments', pageSize: 5 });
  await office.go(`/payments?search=${encodeURIComponent(rows[0].ref)}`);
  await expect(office.main.locator('.filter-bar__count')).toContainText(/^1 of [\d,]+ entries$/);
  await office.go('/settings?tab=reminders');
  const days = office.main.getByLabel('Return or pay by, for missing equipment');
  await days.fill('1');
  await expect(office.main.getByText('day', { exact: true })).toBeVisible();
  await days.fill('2');
  await expect(office.main.getByText('days', { exact: true })).toBeVisible();
});
