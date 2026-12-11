/**
 * A whole list page from a description: tabs, filters, table, totals, pager, and the four states
 * (loading, first use, no results, error). Filters and paging stay in ctx.state while the program is open,
 * and a link such as #/bookings?view=owes opens the list with that filter only.
 *
 *   const list = mountListPage(ctx, {
 *     noun: 'customers',
 *     filters: [
 *       { type: 'search', key: 'search', label: 'Search customers', placeholder: 'Search name or phone' },
 *       { type: 'select', key: 'method', label: 'Method', any: 'Any method', options: [{ value, label }] },
 *       { type: 'check', key: 'owes', label: 'Owes money' },
 *       { type: 'dates', from: 'from', to: 'to', label: 'Dates' },
 *     ],
 *     load: (query) => api.customers.list(query),
 *     columns, rowHref, rowMenu, rowMenuLabel,
 *     footer: (result) => ({ label: 'Total', cells: { owed: money(result.totals.owedCents) } }),
 *     empty: { icon, title, text, action },
 *   });
 *
 * An empty filter is left out of the query, so the main process applies its own default.
 */
import { api, detailsOf, messageOf } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { banner } from './banner.js';
import { blankFilters, buildFilters } from './filters.js';
import { filterBar } from './filter-bar.js';
import { pager } from './pager.js';
import { emptyState, errorState } from './states.js';
import { dataTable } from './table.js';
import { tabs } from './tabs.js';

export function mountListPage(ctx, {
  noun, label = noun, filters = [], tabs: tabSpec = null, columns, load, footer, empty, defaultSort = null, fixed = {},
  rowHref, onOpen, rowMenu, rowMenuLabel, rowKey, density = 'two-line', className = '', above = null, onNew = null, host = ctx.main, onLoaded,
}) {
  const blank = blankFilters(filters);
  const defaults = { ...blank, sort: defaultSort, page: 1, pageSize: 50, ...(tabSpec ? { [tabSpec.key]: tabSpec.items[0].id } : {}) };
  const state = Object.assign(ctx.state, { ...defaults, ...ctx.state });

  const linked = [...Object.keys(blank), ...(tabSpec ? [tabSpec.key] : [])].filter((key) => ctx.query?.[key]);
  if (linked.length > 0) {
    Object.assign(state, defaults);
    for (const key of linked) state[key] = blank[key] === false ? ctx.query[key] !== 'false' : ctx.query[key];
    if (tabSpec && !tabSpec.items.some((item) => item.id === state[tabSpec.key])) state[tabSpec.key] = tabSpec.items[0].id;
  }

  let loadNumber = 0;
  let loaded = false;
  const refilter = () => { state.page = 1; reload(); };
  const controls = buildFilters(filters, state, refilter);
  const isFiltered = () => Object.keys(blank).some((key) => state[key] !== blank[key]);
  const bar = filterBar({
    noun, controls: controls.map((control) => control.el),
    onClear: () => { Object.assign(state, blank); for (const control of controls) control.sync(); refilter(); },
  });

  const table = dataTable({
    label, columns, rowHref, onOpen, rowMenu, rowMenuLabel, rowKey, density, className, sort: state.sort,
    onSort: (sort) => { state.sort = sort; state.page = 1; reload(); },
  });
  const pagerHost = h('div');
  const tabQuery = () => (tabSpec ? { [tabSpec.key]: state[tabSpec.key] } : {});
  const query = () => ({
    ...fixed, ...tabQuery(), page: state.page, pageSize: state.pageSize,
    ...(state.sort ? { sort: state.sort.key, direction: state.sort.direction } : {}),
    ...Object.fromEntries(Object.entries(state).filter(([key, value]) => key in blank && value !== blank[key])
      .map(([key, value]) => [key, filters.find((filter) => filter.key === key)?.number ? Number(value) : value])),
  });

  async function reload({ silent = false } = {}) {
    const mine = (loadNumber += 1);
    bar.setActive(isFiltered());
    if (!silent || !loaded) table.setLoading();
    try {
      const [result, all] = await Promise.all([
        load(query()), isFiltered() ? load({ ...fixed, ...tabQuery(), page: 1, pageSize: 1 }) : null,
      ]);
      if (mine !== loadNumber || !ctx.isCurrent()) return;
      const wasLoaded = loaded;
      loaded = true;
      if (result.rows.length === 0 && result.total > 0 && state.page > 1) { state.page = 1; reload(); return; }
      bar.setCount(result.total, all?.total);
      if (result.total === 0) {
        table.setEmpty(isFiltered()
          ? emptyState({ icon: 'search', title: `No ${noun} match these filters`, text: 'Try fewer filters.', action: { label: 'Clear filters', onClick: () => bar.clearFilters() } })
          : emptyState(typeof empty === 'function' ? empty(state) : empty));
      } else {
        table.setRows(result.rows, { footer: footer?.(result) });
        if (!wasLoaded) ctx.restoreScroll();
      }
      pagerHost.replaceChildren(pager({
        page: result.page, pageSize: result.pageSize, total: result.total,
        onPage: (page) => { state.page = page; reload(); }, onPageSize: (size) => { state.pageSize = size; state.page = 1; reload(); },
      }));
      onLoaded?.(result);
    } catch (error) {
      if (mine !== loadNumber || !ctx.isCurrent()) return;
      bar.clearCount();
      pagerHost.replaceChildren();
      table.setError(errorState({ title: `Could not load ${noun}`, details: detailsOf(error), onRetry: () => reload() }));
    }
    loadCounts();
  }

  const tabControl = tabSpec
    ? tabs({
      label: tabSpec.label ?? label, active: state[tabSpec.key], items: tabSpec.items,
      onChange: (id) => { if (state[tabSpec.key] !== id) { state[tabSpec.key] = id; state.sort = defaultSort; table.setSort(defaultSort); refilter(); } },
    })
    : null;
  async function loadCounts() {
    if (!tabSpec?.counts) return;
    const counts = await tabSpec.counts().catch(() => null);
    if (counts && ctx.isCurrent()) for (const item of tabSpec.items) if (item.count) tabControl.setCount(item.id, (counts[item.count] ?? 0).toLocaleString('en-US'));
  }

  const problems = h('div');
  const body = [filters.length > 0 ? bar.el : null, table.el, pagerHost];
  if (tabControl) {
    tabControl.panel.append(...body.filter(Boolean));
    tabControl.start();
  }
  host.replaceChildren(h('div', { class: 'list-page' }, problems, above, ...(tabControl ? [tabControl.el, tabControl.panel] : body)));

  if (onNew) ctx.shortcuts.set('new', onNew);
  const search = controls.find((control) => control.focus);
  if (search) ctx.shortcuts.set('find', () => search.focus());
  ctx.on('data-changed', () => reload({ silent: true }));
  ctx.on('day-changed', () => reload({ silent: true }));
  const ready = reload();

  return {
    ready, reload, state, table,
    /** Runs an action from a row menu. A refusal stays on the page, above the list. */
    async attempt(action, title = 'Not done.') {
      problems.replaceChildren();
      try {
        return await action();
      } catch (error) {
        const element = banner({ tone: 'danger', title, text: messageOf(error), dismissible: true });
        problems.replaceChildren(element);
        element.focus();
        return undefined;
      }
    },
  };
}

/** Options for a select filter from one of the fixed vocabularies. */
export const optionsOf = (labels) => Object.entries(labels).map(([value, entry]) => ({ value, label: entry.text ?? entry }));

/** Rental item or food categories as filter options. */
export const categoryFilterOptions = (module) => async () => (await api[module].list({ includeArchived: false }))
  .map((category) => ({ value: category.id, label: [category.nameEn, category.nameSi].filter(Boolean).join(' / ') }));
