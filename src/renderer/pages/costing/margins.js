/**
 * Item margins (SCREENS 16): selling price, cost, profit, margin and markup of one serving, with the cost editable in
 * place. A missing cost reads "Cost not set" and the profit stays a dash, never zero or full price (PC-08).
 */
import { button } from '../../components/buttons.js';
import { moneyField } from '../../components/fields.js';
import { categoryFilterOptions, mountListPage } from '../../components/list-page.js';
import { namePair } from '../../components/name-pair.js';
import { MONEY_WIDTH } from '../../components/table.js';
import { api, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { displayName, money } from '../../lib/format.js';
import { costingTabs, percent } from './shared.js';

const DETAIL = ['code', 'nameEn', 'nameSi', 'categoryId', 'description', 'servingUnit', 'sellingPriceCents', 'notes'];

export function mountMargins(ctx) {
  ctx.setHeader({
    title: 'Menu costing', subtitle: 'Estimated figures. Not actual expenses.',
    actions: [button({ label: 'New plate', icon: 'plus', variant: 'primary', onClick: () => ctx.navigate('/costing/new') })],
  });
  const tabStrip = costingTabs(ctx, 'margins');
  const saidSaved = h('p', { class: 'sr-only', role: 'status' });
  const problem = h('p', { class: 'line-error', role: 'alert', hidden: true });
  let list = null;

  /** One cell: the cost and a pencil. Enter saves, Esc cancels (twice if something was typed). */
  function costCell(row) {
    const cell = h('span', { class: 'cost-cell' });
    const show = () => {
      const editButton = button({ label: 'Edit', icon: 'pencil', variant: 'quiet', size: 'sm', onClick: edit });
      editButton.setAttribute('aria-label', `Edit cost of ${displayName(row)}`); // starts with the visible word
      cell.replaceChildren(row.costCents === null ? h('span', { class: 'is-muted' }, 'Cost not set') : money(row.costCents), editButton);
    };
    function edit() {
      const field = moneyField({ name: 'costCents', label: `Cost of ${displayName(row)}`, value: row.costCents, optional: true });
      field.el.querySelector('.field__label')?.classList.add('sr-only');
      let armed = false;
      const stop = () => { problem.hidden = true; show(); cell.querySelector('button')?.focus(); };
      const save = async () => {
        const message = field.validate();
        if (message) { field.focus(); return; }
        try {
          // The whole record is sent with the new cost, so nothing else on the food item can change by accident.
          await api.menuItems.update({ id: row.id, version: row.version, ...Object.fromEntries(DETAIL.map((key) => [key, row[key]])), costCents: field.get() });
          saidSaved.textContent = `Cost saved for ${displayName(row)}.`;
          problem.hidden = true;
          await list.reload({ silent: true });
        } catch (error) {
          problem.textContent = `${messageOf(error)} The cost was not saved.`;
          problem.hidden = false;
          if (error.isStale) list.reload({ silent: true });
          field.focus();
        }
      };
      field.input.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); save(); }
        if (event.key === 'Escape') {
          event.preventDefault(); event.stopPropagation();
          const changed = field.get() !== row.costCents;
          if (changed && !armed) { armed = true; field.setError('Press Esc again to throw away this change.'); return; }
          stop();
        }
      });
      cell.replaceChildren(field.el, button({ label: 'Save', size: 'sm', variant: 'primary', onClick: save }));
      field.focus();
    }
    show();
    return cell;
  }

  list = mountListPage(ctx, {
    noun: 'menu items', label: 'Item margins', host: tabStrip.panel, above: h('div', { class: 'list-above' }, saidSaved, problem),
    filters: [
      { type: 'search', key: 'search', label: 'Search menu items', placeholder: 'Search code, English or Sinhala name' },
      { type: 'select', key: 'categoryId', label: 'Category', any: 'All categories', options: categoryFilterOptions('menuCategories'), number: true },
      { type: 'check', key: 'costMissing', label: 'Cost not set only' },
    ],
    defaultSort: { key: 'name', direction: 'asc' },
    load: ({ costMissing, categoryId, ...query }) => api.menuItems.list({ ...query, categoryId: categoryId ?? null, status: 'active', cost: costMissing ? 'missing' : 'all' }),
    columns: [
      { key: 'name', label: 'Menu item', sort: 'name', cell: (row) => namePair(row, { strong: true }) },
      { key: 'price', label: 'Selling price', sort: 'price', num: true, width: MONEY_WIDTH, cell: (row) => money(row.sellingPriceCents) },
      { key: 'cost', label: 'Cost', sort: 'cost', num: true, width: '230px', cell: costCell },
      { key: 'profit', label: 'Profit per serving', num: true, width: MONEY_WIDTH, cell: (row) => (row.profitCents === null ? '-' : money(row.profitCents)) },
      { key: 'margin', label: 'Margin', sort: 'margin', num: true, width: '90px', cell: (row) => percent(row.marginPercent) },
      { key: 'markup', label: 'Markup', num: true, width: '90px', cell: (row) => percent(row.markupPercent) },
    ],
    empty: { icon: 'calculator', title: 'No menu items yet', text: 'Add dishes on the Food menu, then set their costs here.' },
  });
  // The list filled the tab panel above, so the strip and its panel only need to be put on the page.
  ctx.main.replaceChildren(h('div', { class: 'stack' }, tabStrip.el, tabStrip.panel));
  tabStrip.start();
  return list.ready;
}
