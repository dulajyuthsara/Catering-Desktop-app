/**
 * The one list of page groups. Each group is a folder, `pages/<group>/index.js`, that exports
 * `routes`:
 *
 *   export const routes = [
 *     { path: '/bookings', title: 'Bookings', mount(ctx) { ... } },
 *     { path: '/bookings/:id', title: 'Booking', mount(ctx) { ... } },
 *   ];
 *
 * The first part of the address picks the group: /rentals/dispatch is in `rentals`.
 */
import { groupOf, findRoute } from '../lib/route-match.js';

/** Group name -> loader. Loaders are written out so the folder names are visible and greppable. */
const LOADERS = {
  dashboard: () => import('./dashboard/index.js'),
  calendar: () => import('./calendar/index.js'),
  bookings: () => import('./bookings/index.js'),
  customers: () => import('./customers/index.js'),
  rentals: () => import('./rentals/index.js'), // send out, collect back, missing and damaged
  items: () => import('./items/index.js'),
  menu: () => import('./menu/index.js'),
  costing: () => import('./costing/index.js'),
  invoices: () => import('./invoices/index.js'),
  payments: () => import('./payments/index.js'),
  expenses: () => import('./expenses/index.js'),
  accounting: () => import('./accounting/index.js'),
  reports: () => import('./reports/index.js'),
  activity: () => import('./activity/index.js'),
  backup: () => import('./backup/index.js'),
  settings: () => import('./settings/index.js'),
};

/** Resolves a path to `{ route, params }`, or to `{ title, unknown | error }` for a message page. */
export async function resolveRoute(path) {
  if (path === '/') return resolveRoute('/dashboard');
  const unknown = { title: 'Page not found', unknown: true };
  const group = groupOf(path);
  if (!Object.hasOwn(LOADERS, group)) return unknown;
  try {
    const { routes } = await LOADERS[group]();
    return findRoute(routes, path) ?? unknown;
  } catch (error) {
    console.error(error);
    return { title: 'Page not opened', error };
  }
}
