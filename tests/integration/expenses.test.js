import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, newRequest } from '../helpers/test-app.js';

const TODAY = '2026-12-08';
/** Written with escapes, because the joiner is invisible and easily lost. */
const SRI = '\u0DC1\u0DCA\u200D\u0DBB\u0DD3';
const SRI_WITHOUT_JOINER = SRI.replace('\u200D', '');

async function start(t) {
  const app = createTestApp(t, { today: TODAY });
  const categories = new Map((await app.call('expenseCategories:list')).map((row) => [row.name, row.id]));
  const entry = (details = {}) => ({
    categoryId: categories.get('Vegetables'), description: 'Market', amountCents: 840_000, entryDate: TODAY, method: 'cash',
    reference: '', notes: '', ...details,
  });
  const input = (details) => ({ requestId: newRequest(), ...entry(details) });
  const total = async (filter = {}) => (await app.call('expenses:list', filter)).totals.totalCents;
  return { app, categories, entry, input, total };
}

describe('expenses (Q23, Q24)', () => {
  test('the nine categories the client named are ready', async (t) => {
    const { categories } = await start(t);
    assert.deepEqual([...categories.keys()], ['Raw materials', 'Vegetables', 'Fish', 'Chicken', 'Transport', 'Staff payments',
      'Repairs', 'Electricity', 'Other expenses']);
  });

  test('a double click and a restart record one expense', async (t) => {
    const { app, input, total } = await start(t);
    const request = input();
    const first = await app.call('expenses:record', request);
    app.restart();
    assert.deepEqual(await app.call('expenses:record', request), first);
    assert.deepEqual([first.ref, await total()], ['EXP-0001', 840_000]);
    assert.deepEqual(await app.call('expenses:thisMonth'), { month: '2026-12', totalCents: 840_000, count: 1 });
  });

  test('missing details, future dates and a booking are refused', async (t) => {
    const { app, input } = await start(t);
    for (const details of [{ amountCents: 0 }, { amountCents: -5 }, { description: ' ' }, { categoryId: 999 }, { entryDate: '2026-12-09' }, { method: 'card' }]) {
      await app.refuses('expenses:record', input(details), 'VALIDATION');
    }
    await app.refuses('expenses:record', { ...input(), bookingId: 1 }, 'VALIDATION');
  });

  test('a correction keeps the original, its reversal and the new entry', async (t) => {
    const { app, categories, entry, input, total } = await start(t);
    const { id } = await app.call('expenses:record', input());
    const correction = { requestId: newRequest(), expenseId: id, reason: 'Typed one zero too many', ...entry({ amountCents: 84_000, categoryId: categories.get('Fish') }) };
    await app.refuses('expenses:correct', { ...correction, reason: '' }, 'VALIDATION');
    await app.refuses('expenses:correct', { ...correction, ...entry() }, 'VALIDATION');
    const result = await app.call('expenses:correct', correction);
    assert.deepEqual(await app.call('expenses:correct', correction), result);
    const { rows } = await app.call('expenses:list', {});
    const byRef = Object.fromEntries(rows.map((row) => [row.ref, row]));
    assert.deepEqual([byRef['EXP-0001'].reversedByRef, byRef['EXP-0001'].replacedByRef, byRef['EXP-0001'].amountCents], ['EXP-0002', 'EXP-0003', 840_000]);
    assert.deepEqual([byRef['EXP-0002'].signedCents, byRef['EXP-0003'].replacesRef], [-840_000, 'EXP-0001']);
    assert.equal(await total(), 84_000);
    assert.equal((await app.call('expenses:thisMonth')).count, 1);
    await app.refuses('expenses:correct', { ...correction, requestId: newRequest() }, 'INVALID_STATE');
    await app.refuses('expenses:reverse', { requestId: newRequest(), expenseId: byRef['EXP-0002'].id, reason: 'x' }, 'INVALID_STATE');
    app.reconcile();
  });

  test('an earlier month stays as it was reported', async (t) => {
    const { app, entry, input, total } = await start(t);
    const { id } = await app.call('expenses:record', input({ entryDate: '2026-11-20' }));
    const november = { from: '2026-11-01', to: '2026-11-30' };
    const december = { from: '2026-12-01', to: '2026-12-31' };
    const correction = { requestId: newRequest(), expenseId: id, reason: 'Wrong amount', ...entry({ amountCents: 900_000, entryDate: '2026-11-20' }) };
    const error = await app.refuses('expenses:correct', correction, 'VALIDATION');
    assert.match(error.details.fields.entryDate, /December 2026/);
    await app.call('expenses:correct', { ...correction, entryDate: TODAY });
    assert.deepEqual([await total(november), await total(december)], [840_000, 60_000]);
  });

  test('a reversal brings the total back and happens once', async (t) => {
    const { app, input, total } = await start(t);
    const { id } = await app.call('expenses:record', input());
    const reversal = { requestId: newRequest(), expenseId: id, reason: 'Entered twice' };
    await app.call('expenses:reverse', reversal);
    await app.call('expenses:reverse', reversal);
    await app.refuses('expenses:reverse', { ...reversal, requestId: newRequest() }, 'INVALID_STATE');
    assert.equal(await total(), 0);
  });

  test('F-06: the database refuses to change or delete an expense', async (t) => {
    const { app, input } = await start(t);
    await app.call('expenses:record', input());
    assert.throws(() => app.db.prepare('UPDATE expenses SET amount_cents = 1').run(), /permanent/);
    assert.throws(() => app.db.prepare('DELETE FROM expenses').run(), /permanent/);
  });

  test('S-03: without its log entry an expense is not saved', async (t) => {
    const { app, input } = await start(t);
    const before = app.fingerprint();
    app.context.audit = () => { throw new Error('simulated failure'); };
    assert.equal((await app.registry.call('expenses:record', input())).error.code, 'UNEXPECTED');
    assert.equal(app.fingerprint(), before);
  });

  test('filters and Sinhala search', async (t) => {
    const { app, categories, input, total } = await start(t);
    await app.call('expenses:record', input({ description: `${SRI} Market`, amountCents: 100 }));
    await app.call('expenses:record', input({ description: 'Van hire', categoryId: categories.get('Transport'), method: 'bank_transfer', reference: 'TRF-88', amountCents: 2_000 }));
    for (const [filter, expected] of [
      [{ search: SRI }, 100], [{ search: SRI_WITHOUT_JOINER }, 100], [{ search: 'van' }, 2_000], [{ search: 'trf-8' }, 2_000],
      [{ search: 'transp' }, 2_000], [{ categoryId: categories.get('Vegetables') }, 100], [{ method: 'bank_transfer' }, 2_000],
      [{ from: '2026-12-09' }, 0], [{ search: '_' }, 0],
    ]) assert.equal(await total(filter), expected, JSON.stringify(filter));
  });
});

describe('expense categories', () => {
  test('are added, renamed, archived and deleted only while unused', async (t) => {
    const { app, input, entry } = await start(t);
    const { id } = await app.call('expenseCategories:create', { requestId: newRequest(), name: 'Gas' });
    await app.refuses('expenseCategories:create', { requestId: newRequest(), name: 'gas' }, 'VALIDATION');
    await app.call('expenseCategories:update', { id, version: 1, name: 'Cooking gas' });
    await app.refuses('expenseCategories:update', { id, version: 1, name: 'Old form' }, 'STALE_VERSION');
    const { id: expenseId } = await app.call('expenses:record', input({ categoryId: id }));
    await app.refuses('expenseCategories:remove', { id }, 'INVALID_STATE');
    await app.call('expenseCategories:setArchived', { id, archived: true });
    await app.refuses('expenses:record', input({ categoryId: id }), 'VALIDATION');
    await app.refuses('expenseCategories:create', { requestId: newRequest(), name: 'Cooking gas' }, 'VALIDATION');
    await app.call('expenses:correct', { requestId: newRequest(), expenseId, reason: 'Amount', ...entry({ categoryId: id, amountCents: 5 }) });
    assert.equal((await app.call('expenseCategories:list')).length, 9);
    const { id: unused } = await app.call('expenseCategories:create', { requestId: newRequest(), name: 'Mistake' });
    await app.call('expenseCategories:remove', { id: unused });
  });
});
