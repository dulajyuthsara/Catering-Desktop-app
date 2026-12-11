/**
 * Saved plates (SCREENS 16, Q31): plates kept for later bookings. A booking copies a plate and is never linked to it,
 * so changing or archiving a saved plate never changes a booking (F-05).
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { checkField } from '../../components/fields.js';
import { emptyState, errorState } from '../../components/states.js';
import { statusPill } from '../../components/status.js';
import { dataTable, MONEY_WIDTH } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, money } from '../../lib/format.js';
import { costingTabs } from './shared.js';

export async function mountSaved(ctx) {
  const state = Object.assign(ctx.state, { archived: false, ...ctx.state });
  ctx.setHeader({
    title: 'Menu costing', subtitle: 'Estimated figures. Not actual expenses.',
    actions: [button({ label: 'New plate', icon: 'plus', variant: 'primary', onClick: () => ctx.navigate('/costing/new') })],
  });
  const tabStrip = costingTabs(ctx, 'saved');
  const archived = checkField({ name: 'archived', label: 'Show archived', checked: state.archived });
  const problems = h('div');

  async function setArchived(row, value) {
    problems.replaceChildren();
    try {
      await api.costing.setTemplateArchived({ id: row.id, archived: value });
      toast(`${row.name} ${value ? 'archived' : 'restored'}.`);
      load();
    } catch (error) { problems.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.`, dismissible: true })); }
  }

  const table = dataTable({
    label: 'Saved plates', density: 'two-line', rowHref: (row) => `#/costing/${row.id}`,
    rowMenuLabel: (row) => `Actions for ${row.name}`,
    rowMenu: (row) => [
      { label: 'Open', icon: 'calculator', onSelect: () => ctx.navigate(`/costing/${row.id}`) },
      row.archivedAt ? { label: 'Restore', icon: 'archive-restore', onSelect: () => setArchived(row, false) } : { label: 'Archive', icon: 'archive', onSelect: () => setArchived(row, true) },
    ],
    columns: [
      { key: 'name', label: 'Plate', primary: true, cell: (row) => h('span', { class: 'cell-stack' }, h('span', { class: 'truncate', title: row.name }, row.name), row.notes ? h('small', { class: 'truncate', title: row.notes }, row.notes) : null) },
      { key: 'items', label: 'Food items', num: true, width: '110px', cell: (row) => h('span', { class: 'cell-stack' }, count(row.itemCount), row.archivedItemCount > 0 ? h('small', null, `${count(row.archivedItemCount)} archived`) : null) },
      { key: 'servings', label: 'Plates', num: true, width: '90px', cell: (row) => count(row.servings) },
      { key: 'price', label: 'Agreed price per plate', num: true, width: MONEY_WIDTH, cell: (row) => (row.agreedPriceCents === null ? h('span', { class: 'is-muted' }, 'Items added up') : money(row.agreedPriceCents)) },
      { key: 'status', label: 'Status', width: '100px', cell: (row) => (row.archivedAt ? statusPill('Archived', 'neutral') : statusPill('Active', 'success')) },
    ],
  });

  async function load() {
    table.setLoading();
    try {
      const rows = await api.costing.listTemplates({ includeArchived: state.archived });
      if (!ctx.isCurrent()) return;
      if (rows.length === 0) {
        table.setEmpty(emptyState({
          icon: 'calculator', title: 'No saved plates yet', text: 'Work out a plate in the calculator, then save it to use again in bookings.',
          action: { label: 'New plate', icon: 'plus', onClick: () => ctx.navigate('/costing/new') },
        }));
      } else { table.setRows(rows); ctx.restoreScroll(); }
    } catch (error) {
      table.setError(errorState({ title: 'Could not load saved plates', details: detailsOf(error), onRetry: load }));
    }
  }
  archived.onChange(() => { state.archived = archived.get(); load(); });
  tabStrip.panel.append(problems, h('div', { class: 'filter-bar' }, archived.el), table.el);
  ctx.main.replaceChildren(h('div', { class: 'stack' }, tabStrip.el, tabStrip.panel));
  tabStrip.start();
  ctx.on('data-changed', load);
  await load();
}
