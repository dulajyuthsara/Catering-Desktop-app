/** Activity log (SCREENS section 24, S-03): who did what, when and why. Nothing here can be changed. */
import { addDays } from '/shared/dates.js';
import { button } from '../../components/buttons.js';
import { openDrawer } from '../../components/dialog.js';
import { mountListPage } from '../../components/list-page.js';
import { definitionList } from '../../components/panel.js';
import { api } from '../../lib/api.js';
import { h, icon } from '../../lib/dom.js';
import { formatTimestamp } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { changesOf } from './changes.js';

const AREAS = {
  bookings: 'Bookings', customers: 'Customers', catalogue: 'Items and food', trips: 'Send out and collect', money: 'Money', invoices: 'Invoices',
  backup: 'Backup and restore', settings: 'Settings',
};

/** Where the record is, for the kinds that have a page or a list to search. */
const ADDRESSES = {
  booking: (row) => `#/bookings/${row.entityId}`,
  customer: (row) => `#/customers/${row.entityId}`,
  item: (row) => `#/items/${row.entityId}`,
  equipment_set: (row) => `#/items/sets?search=${encodeURIComponent(row.entityRef)}`,
  menu_item: (row) => `#/menu?search=${encodeURIComponent(row.entityRef)}`,
  menu_template: (row) => `#/costing/${row.entityId}`,
  expense: (row) => `#/expenses?search=${encodeURIComponent(row.entityRef)}`,
};
const addressOf = (row) => (row.entityId && !row.action.endsWith('.deleted') ? ADDRESSES[row.entityType]?.(row) : undefined);
const recordLink = (row, onClick) => {
  if (row.entityType === 'settings') return 'Settings'; // its reference is the name of a section, for developers
  const href = addressOf(row);
  return href ? h('a', { href, onClick }, row.entityRef) : row.entityRef;
};

function openDetails(row) {
  const changes = changesOf(row);
  const drawer = openDrawer({
    title: 'What happened',
    body: h('div', { class: 'stack' },
      h('p', { class: 'activity__sentence' }, row.summary),
      definitionList([
        ['Who', row.operator], ['When', formatTimestamp(row.createdAt)], ['Computer', row.workstation],
        ...(row.entityRef ? [['Record', recordLink(row, () => drawer.close())]] : []), ...(row.reason ? [['Reason', row.reason]] : []),
      ]),
      changes.length > 0 ? h('table', { class: 'table table--lines activity__changes', 'aria-label': 'What was saved' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'Field')), row.before ? h('th', { scope: 'col' }, 'Before') : null, h('th', { scope: 'col' }, row.before ? 'After' : 'Saved'))),
        h('tbody', null, changes.map(({ label, before, after }) => h('tr', null, h('th', { scope: 'row' }, label), row.before ? h('td', null, before) : null, h('td', null, after))))) : null),
    footer: [button({ label: 'Close', onClick: () => drawer.close() })],
  });
}

async function mountActivity(ctx) {
  ctx.setHeader({ title: 'Activity log' });
  // The last week first. After that the person's own dates stay while the program is open.
  if (ctx.state.from === undefined) Object.assign(ctx.state, { from: addDays(session.today, -6), to: session.today });
  const list = mountListPage(ctx, {
    noun: 'entries', label: 'Activity log', onOpen: openDetails,
    filters: [
      { type: 'search', key: 'search', label: 'Search the activity log', placeholder: 'Search text or number' },
      { type: 'dates', from: 'from', to: 'to', label: 'Dates' },
      { type: 'select', key: 'operator', label: 'Who', any: 'Anyone', options: async () => (await api.activity.operators()).map((name) => ({ value: name, label: name })) },
      { type: 'select', key: 'area', label: 'Area', any: 'All areas', options: Object.entries(AREAS).map(([value, label]) => ({ value, label })) },
      { type: 'check', key: 'correctionsOnly', label: 'Overrides and corrections only' },
    ],
    load: (query) => api.activity.list(query),
    columns: [
      { key: 'when', label: 'When', width: '180px', cell: (row) => formatTimestamp(row.createdAt) },
      { key: 'who', label: 'Who', width: '120px', cell: (row) => h('span', { class: 'truncate', title: row.operator }, row.operator) },
      { key: 'what', label: 'What happened', primary: true, cell: (row) => row.summary },
      { key: 'record', label: 'Record', width: '130px', cell: (row) => h('span', { class: 'truncate', title: row.entityRef }, recordLink(row)) },
      { key: 'reason', label: 'Reason', width: '22%', cell: (row) => h('span', { class: 'truncate', title: row.reason }, row.reason) },
      { key: 'more', label: h('span', { class: 'sr-only' }, 'Details'), width: '40px', cell: () => icon('chevron-right') },
    ],
    empty: { icon: 'history', title: 'No activity yet', text: 'What you do in the program is listed here.' },
  });
  await list.ready;
}

export const routes = [{ path: '/activity', title: 'Activity log', mount: mountActivity }];
