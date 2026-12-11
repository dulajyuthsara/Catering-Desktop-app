/**
 * Menu costing group (SCREENS 16). /costing shows the item margins, or the saved plates with ?tab=saved.
 * /costing/new and /costing/:id are the plate calculator. Literal routes win over :id.
 */
import { mountMargins } from './margins.js';
import { mountPlate } from './plate.js';
import { mountSaved } from './saved.js';

const mountStart = (ctx) => (ctx.query?.tab === 'saved' ? mountSaved(ctx) : mountMargins(ctx));

export const routes = [
  { path: '/costing', title: 'Menu costing', mount: mountStart },
  { path: '/costing/new', title: 'Plate calculator', mount: mountPlate },
  { path: '/costing/:id', title: 'Saved plate', mount: mountPlate },
];
