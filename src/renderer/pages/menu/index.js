/** Food menu group: one list page. Categories open in a dialog from it (SCREENS 15). */
import { mountMenuList } from './list.js';

export const routes = [{ path: '/menu', title: 'Food menu', mount: mountMenuList }];
