/**
 * Rental items list: the reference list page.
 * Pattern: state in ctx.state (kept while the program is open), one load() that handles every state,
 * server-side sort, filter and paging, a table with a real link in the first cell, and a row menu.
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { checkField, searchField, selectField } from '../../components/fields.js';
import { filterBar } from '../../components/filter-bar.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { pager } from '../../components/pager.js';
import { emptyState, errorState } from '../../components/states.js';
import { itemStatusLabels } from '../../components/status.js';
import { dataTable } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, money } from '../../lib/format.js';
import { openAdjustDialog } from './adjust-dialog.js';
import { openItemDialog } from './item-dialog.js';
import { itemTitle } from './shared.js';

const DEFAULTS = { search: '', categoryId: '', archived: false, lowOnly: false, sort: { key: 'name', direction: 'asc' }, page: 1, pageSize: 50 };

export async function mountItemList(ctx) {
  const state = Object.assign(ctx.state, { ...DEFAULTS, ...ctx.state });
  let loadNumber = 0;
  let loaded = false;

  const add = button({ label: 'Add item', icon: 'plus', variant: 'primary', title: 'Add item (Ctrl+N)', onClick: () => openAdd() });
  ctx.setHeader({ title: 'Rental items', actions: [add] });

  const search = searchField({
    label: 'Search rental items', placeholder: 'Search code or name', value: state.search,
    onSearch: (value) => { state.search = value; state.page = 1; load(); },
  });
  const category = selectField({ name: 'category', label: 'Category', placeholder: 'All categories', options: [], value: state.categoryId });
  category.el.classList.add('field--inline');
  category.input.setAttribute('aria-label', 'Category');
  category.el.querySelector('label').classList.add('sr-only');
  const lowOnly = checkField({ name: 'low', label: 'Low stock only', checked: state.lowOnly });
  const archived = checkField({ name: 'archived', label: 'Show archived', checked: state.archived });
  category.onChange(() => { state.categoryId = category.get(); state.page = 1; load(); });
  lowOnly.onChange(() => { state.lowOnly = lowOnly.get(); state.page = 1; load(); });
  archived.onChange(() => { state.archived = archived.get(); state.page = 1; load(); });

  const filters = filterBar({
    noun: 'items',
    controls: [search.el, category.el, lowOnly.el, archived.el],
    onClear: () => {
      Object.assign(state, { search: '', categoryId: '', archived: false, lowOnly: false, page: 1 });
      search.set(''); category.set(''); lowOnly.set(false); archived.set(false);
      load();
    },
  });

  const table = dataTable({
    label: 'Rental items', density: 'two-line', className: 'items-table', sort: state.sort,
    onSort: (sort) => { state.sort = sort; state.page = 1; load(); },
    rowHref: (row) => `#/items/${row.id}`,
    rowMenuLabel: (row) => `Actions for ${itemTitle(row)}`,
    rowMenu: (row) => [
      { label: 'Open', icon: 'package', onSelect: () => ctx.navigate(`/items/${row.id}`) },
      { label: 'Edit', icon: 'pencil', onSelect: () => openEdit(row.id) },
      { label: 'Adjust stock', icon: 'plus', onSelect: () => adjust(row.id) },
      { separator: true },
      row.archivedAt
        ? { label: 'Restore item', icon: 'archive-restore', onSelect: () => archive(row, false) }
        : { label: 'Archive', icon: 'archive', onSelect: () => archive(row, true) },
    ],
    columns: [
      { key: 'code', label: 'Code', sort: 'code', width: '92px', primary: true, cell: (row) => h('span', { class: 'truncate' }, row.code) },
      { key: 'name', label: 'Item', sort: 'name', cell: (row) => namePair(row, { strong: true }) },
      { key: 'category', label: 'Category', sort: 'category', width: '140px', cell: (row) => namePair({ nameEn: row.categoryNameEn, nameSi: row.categoryNameSi }) },
      { key: 'owned', label: 'Total owned', sort: 'owned', num: true, width: '100px', cell: (row) => count(row.ownedQty) },
      { key: 'store', label: 'In store', num: true, width: '80px', cell: (row) => count(row.onHandQty) },
      { key: 'out', label: 'Out with customers', sort: 'out', num: true, width: '112px', cell: (row) => count(row.outQty) },
      { key: 'damaged', label: 'Damaged', sort: 'damaged', num: true, width: '92px', cell: (row) => count(row.damagedQty) },
      { key: 'price', label: 'Price per event', sort: 'price', num: true, width: '120px', cell: (row) => money(row.rentalPriceCents) },
      { key: 'status', label: 'Status', width: '104px', cell: (row) => h('span', { class: 'status-stack' }, itemStatusLabels(row)) },
    ],
  });
  const pagerHost = h('div');
  ctx.main.replaceChildren(h('div', { class: 'list-page' }, filters.el, table.el, pagerHost));

  const isFiltered = () => state.search !== '' || state.categoryId !== '' || state.lowOnly;
  filters.setActive(isFiltered() || state.archived);

  const query = (extra = {}) => ({
    page: state.page, pageSize: state.pageSize, sort: state.sort.key, direction: state.sort.direction,
    search: state.search, categoryId: state.categoryId === '' ? null : Number(state.categoryId),
    status: state.archived ? 'all' : 'active', stock: state.lowOnly ? 'low' : 'all', ...extra,
  });

  async function load({ silent = false } = {}) {
    const mine = (loadNumber += 1);
    filters.setActive(isFiltered() || state.archived);
    if (!silent || !loaded) table.setLoading();
    try {
      const [result, all] = await Promise.all([
        api.items.list(query()),
        isFiltered() ? api.items.list({ page: 1, pageSize: 1, status: state.archived ? 'all' : 'active' }) : null,
      ]);
      if (mine !== loadNumber || !ctx.isCurrent()) return;
      loaded = true;
      filters.setCount(result.total, all ? all.total : undefined);
      if (result.rows.length === 0 && result.total > 0 && state.page > 1) { state.page = 1; load(); return; }
      if (result.total === 0) {
        table.setEmpty(isFiltered()
          ? emptyState({ icon: 'search', title: 'No items match these filters', text: 'Try fewer filters.', action: { label: 'Clear filters', onClick: () => filters.clearFilters() } })
          : emptyState({ icon: 'package', title: 'No rental items yet', text: 'Add the plates, cups, buffet sets and other equipment you rent out.', action: { label: 'Add item', icon: 'plus', onClick: () => openAdd() } }));
      } else {
        table.setRows(result.rows);
        ctx.restoreScroll();
      }
      pagerHost.replaceChildren(pager({
        page: result.page, pageSize: result.pageSize, total: result.total,
        onPage: (page) => { state.page = page; load(); }, onPageSize: (size) => { state.pageSize = size; state.page = 1; load(); },
      }));
    } catch (error) {
      if (mine !== loadNumber) return;
      filters.clearCount();
      table.setError(errorState({ title: 'Could not load rental items', details: detailsOf(error), onRetry: () => load() }));
      console.error(messageOf(error));
    }
  }

  async function openAdd() { await openItemDialog({ onSaved: () => load({ silent: true }) }); }
  async function openEdit(id) {
    try { await openItemDialog({ item: await api.items.get({ id }), onSaved: () => load({ silent: true }) }); } catch (error) { showProblem(error); }
  }
  async function adjust(id) {
    try { openAdjustDialog({ item: await api.items.get({ id }), onSaved: () => load({ silent: true }) }); } catch (error) { showProblem(error); }
  }
  async function archive(row, value) {
    try {
      await api.items.setArchived({ id: row.id, archived: value });
      toast(`${itemTitle(row)} ${value ? 'archived' : 'restored'}.`);
      load({ silent: true });
    } catch (error) { showProblem(error); }
  }
  function showProblem(error) {
    ctx.main.prepend(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.`, dismissible: true }));
  }

  ctx.shortcuts.set('new', openAdd);
  ctx.shortcuts.set('find', () => search.focus());
  ctx.on('data-changed', () => load({ silent: true }));
  ctx.on('day-changed', () => load({ silent: true }));

  // The category list comes from the main process, and may be empty on first use.
  api.itemCategories.list({ includeArchived: false }).then((categories) => {
    category.setOptions(categories.map((entry) => ({ value: entry.id, label: namePairText(entry) })), state.categoryId);
  }).catch(() => {});
  await load();
}
