import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from 'node:module';

// The renderer imports shared code as '/shared/x.js' (app://ui/shared/). Map that address to src/shared for Node.
const hook = `export function resolve(specifier, context, next) {
  if (specifier.startsWith('/shared/')) return next(new URL('../../src/shared/' + specifier.slice(8), '${import.meta.url}').href, context);
  return next(specifier, context);
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);

const { parseDateInput, parseQuantity, readMoney } = await import('../../src/renderer/lib/parse.js');
const { buildHash, findRoute, groupOf, matchPath, parseHash } = await import('../../src/renderer/lib/route-match.js');
const { activeNavId, NAV } = await import('../../src/renderer/shell/nav.js');

test('quantities accept whole numbers with thousands separators only', () => {
  assert.equal(parseQuantity('20'), 20);
  assert.equal(parseQuantity(' 1,200 '), 1200);
  assert.equal(parseQuantity('0'), 0);
  for (const bad of ['', '1.5', '-3', '1,20', 'abc', '12 000a', '99999999999999999999']) assert.equal(parseQuantity(bad), null, bad);
});

test('dates accept day-first text and words, and refuse impossible dates', () => {
  const today = '2026-12-08';
  assert.equal(parseDateInput('12/12/2026', today), '2026-12-12');
  assert.equal(parseDateInput('1-2-2027', today), '2027-02-01');
  assert.equal(parseDateInput('12 Dec 2026', today), '2026-12-12');
  assert.equal(parseDateInput('5 december 2026', today), '2026-12-05');
  assert.equal(parseDateInput('2026-12-12', today), '2026-12-12');
  assert.equal(parseDateInput('Today', today), '2026-12-08');
  assert.equal(parseDateInput('tomorrow', '2026-12-31'), '2027-01-01');
  for (const bad of ['', '31/02/2026', '12/13/2026', '12 Foo 2026', 'next week', '2026-02-30']) assert.equal(parseDateInput(bad, today), null, bad);
});

test('money text is read into integer cents and refuses bad input', () => {
  assert.deepEqual(readMoney('12,500.50'), { cents: 1250050 });
  assert.deepEqual(readMoney('LKR 12500'), { cents: 1250000 });
  assert.equal(readMoney('  ').empty, true);
  assert.match(readMoney('12.345').error, /up to 2 decimals/);
  assert.match(readMoney('abc').error, /Enter an amount/);
  assert.match(readMoney('0', { allowZero: false }).error, /more than LKR 0.00/);
  assert.equal(readMoney('0').cents, 0);
});

test('hash routes parse with and without the leading slash', () => {
  assert.deepEqual(parseHash('#/items/12?tab=stock'), { path: '/items/12', query: { tab: 'stock' } });
  assert.deepEqual(parseHash('bookings/12'), { path: '/bookings/12', query: {} });
  assert.deepEqual(parseHash('#rentals/losses?view=missing'), { path: '/rentals/losses', query: { view: 'missing' } });
  assert.deepEqual(parseHash(''), { path: '/', query: {} });
  assert.equal(buildHash('/items', { a: 1, b: '', c: undefined }), '#/items?a=1');
});

test('literal routes beat parameter routes and parameters are decoded', () => {
  const routes = [{ path: '/items/:id' }, { path: '/items/categories' }, { path: '/items' }];
  assert.equal(findRoute(routes, '/items/categories').route.path, '/items/categories');
  assert.deepEqual(findRoute(routes, '/items/12').params, { id: '12' });
  assert.equal(findRoute(routes, '/items/a/b'), null);
  assert.deepEqual(matchPath('/x/:name', '/x/a%20b'), { name: 'a b' });
  assert.equal(matchPath('/x/:name', '/x/%E0%A4%A'), null);
  assert.equal(groupOf('/rentals/dispatch'), 'rentals');
});

test('the menu marks the longest matching entry as current', () => {
  assert.equal(activeNavId('/items'), 'items');
  assert.equal(activeNavId('/items/12'), 'items');
  assert.equal(activeNavId('/items/categories'), 'categories');
  assert.equal(activeNavId('/rentals/returns'), 'returns');
  assert.equal(activeNavId('/nowhere'), null);
  const ids = NAV.flatMap((group) => group.items.map((item) => item.id));
  assert.equal(new Set(ids).size, ids.length, 'menu ids are unique');
});
