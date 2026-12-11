/** The items group: the reference page group. Copy this folder when you build a new one. */
import { mountCategories } from './categories.js';
import { mountItemDetail } from './detail.js';
import { mountItemList } from './list.js';
import { mountSets } from './sets.js';

export const routes = [
  { path: '/items', title: 'Rental items', mount: mountItemList },
  { path: '/items/categories', title: 'Item categories', mount: mountCategories },
  { path: '/items/sets', title: 'Equipment sets', mount: mountSets },
  { path: '/items/:id', title: 'Rental item', mount: mountItemDetail },
];
