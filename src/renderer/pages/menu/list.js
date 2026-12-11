/**
 * Food menu (SCREENS 15, Q7, Q17): the dishes staff sell, with price and an optional cost.
 * Cost and profit are estimates for the office (F-10). A missing cost is said, never counted as free (PC-08).
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { confirmDialog } from '../../components/dialog.js';
import { categoryFilterOptions, mountListPage } from '../../components/list-page.js';
import { namePair } from '../../components/name-pair.js';
import { statusPill } from '../../components/status.js';
import { MONEY_WIDTH } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { api, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { displayName, money } from '../../lib/format.js';
import { openMenuCategoriesDialog } from './categories.js';
import { openMenuItemDialog } from './item-dialog.js';

export const costCell = (row) => (row.costCents === null ? h('span', { class: 'is-muted' }, 'Cost not set') : money(row.costCents));

export async function mountMenuList(ctx) {
  let list = null;
  const reload = () => list?.reload({ silent: true });
  const add = () => openMenuItemDialog({ onSaved: reload });
  const edit = async (row) => {
    try { await openMenuItemDialog({ item: await api.menuItems.get({ id: row.id }), onSaved: reload }); } catch (error) { showProblem(error); }
  };
  const problems = h('div');
  const showProblem = (error) => problems.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.`, dismissible: true }));

  ctx.setHeader({
    title: 'Food menu',
    actions: [
      button({ label: 'Manage categories', icon: 'tags', onClick: () => openMenuCategoriesDialog({ onChanged: reload }) }),
      button({ label: 'Add menu item', icon: 'plus', variant: 'primary', title: 'Add menu item (Ctrl+N)', onClick: add }),
    ],
  });

  async function archive(row, archived) {
    try {
      await api.menuItems.setArchived({ id: row.id, archived });
      toast(`${displayName(row)} ${archived ? 'archived' : 'restored'}.`);
      reload();
    } catch (error) { showProblem(error); }
  }

  /** Only food that was never booked or saved on a plate can go; the main process decides and says why not. */
  async function remove(row) {
    const sure = await confirmDialog({
      title: `Delete ${displayName(row)}?`, confirmLabel: 'Delete menu item', danger: true,
      text: 'Delete is only for food added by mistake. If it was ever used in a booking or on a saved plate, archive it instead.',
    });
    if (!sure) return;
    try {
      await api.menuItems.remove({ id: row.id });
      toast(`${displayName(row)} deleted.`);
      reload();
    } catch (error) { showProblem(error); }
  }

  list = mountListPage(ctx, {
    noun: 'menu items', label: 'Food menu', onNew: add, above: problems,
    filters: [
      { type: 'search', key: 'search', label: 'Search menu items', placeholder: 'Search code, English or Sinhala name' },
      { type: 'select', key: 'categoryId', label: 'Category', any: 'All categories', options: categoryFilterOptions('menuCategories'), number: true },
      { type: 'check', key: 'archived', label: 'Show archived' },
    ],
    defaultSort: { key: 'name', direction: 'asc' },
    // The list page speaks in filters; the main process speaks in a status.
    load: ({ archived, categoryId, ...query }) => api.menuItems.list({ ...query, categoryId: categoryId ?? null, status: archived ? 'all' : 'active' }),
    rowMenuLabel: (row) => `Actions for ${displayName(row)}`,
    rowMenu: (row) => [
      { label: 'Edit', icon: 'pencil', onSelect: () => edit(row) },
      row.archivedAt
        ? { label: 'Restore', icon: 'archive-restore', onSelect: () => archive(row, false) }
        : { label: 'Archive', icon: 'archive', onSelect: () => archive(row, true) },
      { separator: true },
      { label: 'Delete (unused only)', icon: 'trash-2', danger: true, onSelect: () => remove(row) },
    ],
    columns: [
      { key: 'code', label: 'Code', sort: 'code', width: '88px', cell: (row) => h('span', { class: 'truncate' }, row.code) },
      {
        key: 'name', label: 'Menu item', sort: 'name', primary: true,
        cell: (row) => h('button', { class: 'link-button row-link', type: 'button', onClick: () => edit(row) }, namePair(row, { strong: true })),
      },
      { key: 'category', label: 'Category', sort: 'category', width: '150px', cell: (row) => namePair({ nameEn: row.categoryNameEn, nameSi: row.categoryNameSi }) },
      { key: 'serving', label: 'Serving', width: '110px', cell: (row) => h('span', { class: 'truncate', title: row.servingUnit }, row.servingUnit) },
      { key: 'price', label: 'Selling price', sort: 'price', num: true, width: MONEY_WIDTH, cell: (row) => money(row.sellingPriceCents) },
      { key: 'cost', label: 'Cost per serving', sort: 'cost', num: true, width: MONEY_WIDTH, cell: costCell },
      { key: 'status', label: 'Status', width: '100px', cell: (row) => (row.archivedAt ? statusPill('Archived', 'neutral') : statusPill('Active', 'success')) },
    ],
    empty: {
      icon: 'utensils', title: 'No menu items yet', text: 'Add the dishes you sell, in English, Sinhala or both.',
      action: { label: 'Add menu item', icon: 'plus', onClick: add },
    },
  });
  await list.ready;
}
