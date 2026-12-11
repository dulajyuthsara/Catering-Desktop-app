import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTestApp, make, newRequest } from '../helpers/test-app.js';

const details = (changes = {}) => ({
  name: 'Sunil Perera', phone: '077 123 4567', phoneAlt: '', address: '', email: '', notes: '', ...changes,
});

describe('customers', () => {
  test('are found by name, reference or any way of writing the phone number', async (t) => {
    const app = createTestApp(t);
    const { id, ref } = await app.call('customers:create', { requestId: newRequest(), ...details() });
    await make.customer(app);
    for (const search of ['sunil', 'PERERA', ref, '0771234567', '+94 77 123 4567', '123 45']) {
      const { rows, total } = await app.call('customers:list', { search });
      assert.deepEqual([rows.map((row) => row.id), total], [[id], 1], search);
      assert.deepEqual((await app.call('customers:pick', { search })).map((row) => row.id), [id], search);
    }
    assert.equal((await app.call('customers:list', { search: '%' })).total, 0, 'a wildcard is ordinary text');
  });

  test('the digits of a reference are not taken for a phone number', async (t) => {
    const app = createTestApp(t);
    const { id: customerId } = await app.call('customers:create', { requestId: newRequest(), ...details({ phone: '077 000 1001' }) });
    const itemId = await make.item(app, { openingQuantity: 50 });
    const first = await make.booking(app, { items: [[itemId, 1]] });
    const second = await make.booking(app, { customerId, items: [[itemId, 1]] });
    const { ref } = await app.call('bookings:get', { id: first.id });
    assert.equal(ref, 'BK-0001', 'its digits are part of the phone number above');
    const find = async (search) => (await app.call('bookings:list', { search })).rows.map((row) => row.id);
    assert.deepEqual(await find(ref), [first.id]);
    assert.deepEqual(await find('000 1001'), [second.id]);
  });

  test('a likely duplicate is shown and never blocked', async (t) => {
    const app = createTestApp(t);
    const { id } = await app.call('customers:create', { requestId: newRequest(), ...details() });
    const similar = (changes) => app.call('customers:similar', { name: 'Other', phone: '', phoneAlt: '', ...changes });
    assert.deepEqual((await similar({ phone: '+94771234567' })).map((row) => row.id), [id]);
    assert.deepEqual((await similar({ phoneAlt: '0771234567' })).map((row) => row.id), [id]);
    assert.deepEqual((await similar({ name: 'sunil  perera' })).map((row) => row.id), [id]);
    assert.deepEqual(await similar({ phone: '0771234568' }), []);
    assert.deepEqual(await similar({ phone: '0771234567', exceptId: id }), []);
    await app.call('customers:create', { requestId: newRequest(), ...details() });
    assert.equal((await app.call('customers:list', {})).total, 2);
  });

  test('a double click adds one customer', async (t) => {
    const app = createTestApp(t);
    const input = { requestId: newRequest(), ...details() };
    assert.deepEqual(await app.call('customers:create', input), await app.call('customers:create', input));
    assert.equal((await app.call('customers:list', {})).total, 1);
  });

  test('details are checked, and an outdated form cannot overwrite newer ones', async (t) => {
    const app = createTestApp(t);
    const { id } = await app.call('customers:create', { requestId: newRequest(), ...details() });
    const refused = await app.refuses('customers:update', { id, version: 1, ...details({ phone: 'none', email: 'nobody' }) }, 'VALIDATION');
    assert.deepEqual(Object.keys(refused.details.fields).sort(), ['email', 'phone']);
    await app.call('customers:update', { id, version: 1, ...details({ address: '2 Sample Lane' }) });
    await app.refuses('customers:update', { id, version: 1, ...details({ address: 'Old form' }) }, 'STALE_VERSION');
    assert.equal((await app.call('customers:get', { id })).address, '2 Sample Lane');
  });

  test('contact details stay out of the activity log', async (t) => {
    const app = createTestApp(t);
    const { id } = await app.call('customers:create', { requestId: newRequest(), ...details() });
    await app.call('customers:update', { id, version: 1, ...details({ phone: '0719998888', address: '3 Private Road' }) });
    assert.doesNotMatch(JSON.stringify(app.db.prepare('SELECT * FROM activity_logs').all()), /1234567|123 4567|9998888|Private Road/);
  });

  test('a customer with open work is neither archived nor deleted', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app);
    const customerId = await make.customer(app);
    const booking = await make.booking(app, { customerId, items: [[itemId, 10]] });
    await app.refuses('customers:setArchived', { id: customerId, archived: true }, 'INVALID_STATE');
    await app.refuses('customers:remove', { id: customerId }, 'INVALID_STATE');
    await app.call('bookings:cancel', { requestId: newRequest(), id: booking.id, version: booking.version, reason: 'Moved away' });
    await app.call('customers:setArchived', { id: customerId, archived: true });
    await app.refuses('customers:remove', { id: customerId }, 'INVALID_STATE');
    assert.deepEqual(await app.call('customers:pick', { search: '' }), []);

    const unused = await make.customer(app);
    await app.call('customers:remove', { id: unused });
    await app.refuses('customers:get', { id: unused }, 'NOT_FOUND');
  });

  test('what one booking owes is never hidden by credit on another', async (t) => {
    const app = createTestApp(t);
    const itemId = await make.item(app, { rentalPriceCents: 1_000 });
    const customerId = await make.customer(app);
    await make.booking(app, { customerId, items: [[itemId, 10]] });
    const paid = await make.booking(app, { customerId, items: [[itemId, 5]] });
    await make.pay(app, paid.id, 7_000, { keepExtra: true });
    const customer = await app.call('customers:get', { id: customerId });
    assert.deepEqual([customer.owedCents, customer.creditCents, customer.bookingCount], [10_000, 2_000, 2]);
    assert.deepEqual((await app.call('customers:list', { owes: true })).rows.map((row) => row.id), [customerId]);
  });
});
