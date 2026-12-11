/** Customers: the list (SCREENS section 9). A customer's debts and credits are never set off against each other. */
import { button } from '../../components/buttons.js';
import { mountListPage } from '../../components/list-page.js';
import { statusPill } from '../../components/status.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, dateOrDash, money } from '../../lib/format.js';
import { openCustomerDialog } from './customer-dialog.js';
import { mountCustomerDetail } from './detail.js';

async function mountCustomerList(ctx) {
  const open = (customer) => ctx.navigate(`/customers/${customer.id}`);
  const add = () => openCustomerDialog({ onSaved: open, onOpenExisting: open });
  ctx.setHeader({ title: 'Customers', actions: [button({ label: 'Add customer', icon: 'plus', variant: 'primary', title: 'Add customer (Ctrl+N)', onClick: add })] });

  const list = mountListPage(ctx, {
    noun: 'customers', label: 'Customers', defaultSort: { key: 'name', direction: 'asc' }, onNew: add,
    filters: [
      { type: 'search', key: 'search', label: 'Search customers', placeholder: 'Search name, phone or customer no.' },
      { type: 'check', key: 'owes', label: 'Owes money' },
      { type: 'check', key: 'hasEquipment', label: 'Has equipment out' },
      { type: 'select', key: 'status', label: 'Records', any: 'Active customers', options: [{ value: 'archived', label: 'Archived customers' }, { value: 'all', label: 'All customers' }] },
    ],
    load: (query) => api.customers.list(query),
    rowHref: (row) => `#/customers/${row.id}`,
    rowMenuLabel: (row) => `Actions for ${row.name}`,
    rowMenu: (row) => [
      { label: 'Open', icon: 'user-round', onSelect: () => open(row) },
      { label: 'Edit', icon: 'pencil', onSelect: () => list.attempt(async () => openCustomerDialog({ customer: await api.customers.get({ id: row.id }), onOpenExisting: open })) },
      ...(row.archivedAt ? [] : [{ label: 'New booking for this customer', icon: 'plus', onSelect: () => ctx.navigate(`/bookings/new?customer=${row.id}`) }]),
      { separator: true },
      { label: row.archivedAt ? 'Restore' : 'Archive', icon: row.archivedAt ? 'archive-restore' : 'archive', onSelect: () => setArchived(row) },
    ],
    columns: [
      { key: 'name', label: 'Name', sort: 'name', primary: true, cell: (row) => h('span', { class: 'cell-stack' }, h('span', { class: 'truncate' }, row.name), h('small', null, row.ref)) },
      { key: 'phone', label: 'Phone', width: '150px', cell: (row) => h('span', { class: 'cell-stack' }, h('span', null, row.phone), row.phoneAlt ? h('small', null, row.phoneAlt) : null) },
      { key: 'address', label: 'Address', cell: (row) => h('span', { class: 'truncate', title: row.address }, row.address) },
      { key: 'bookings', label: 'Bookings', sort: 'bookings', num: true, width: '92px', cell: (row) => count(row.bookingCount) },
      { key: 'last', label: 'Last event', sort: 'lastEvent', width: '116px', cell: (row) => dateOrDash(row.lastEventDate) },
      { key: 'out', label: 'Equipment out', num: true, width: '100px', cell: (row) => (row.outQty > 0 ? count(row.outQty) : '-') },
      {
        key: 'owed', label: 'Customer owes', sort: 'owed', num: true, width: '150px',
        cell: (row) => h('span', { class: 'cell-stack' }, h('span', { class: row.owedCents > 0 ? 'is-strong' : 'is-muted' }, money(row.owedCents)),
          row.creditCents > 0 ? h('small', null, `In credit ${money(row.creditCents)}`) : null),
      },
      { key: 'state', label: 'Record', width: '92px', cell: (row) => (row.archivedAt ? statusPill('Archived') : h('span', { class: 'is-muted' }, 'Active')) },
    ],
    empty: (state) => (state.status === '' ? {
      icon: 'users', title: 'No customers yet', text: 'Add the people who book food or equipment.', action: { label: 'Add customer', icon: 'plus', onClick: add },
    } : { icon: 'users', title: 'No customers here' }),
  });

  const setArchived = (row) => list.attempt(async () => {
    await api.customers.setArchived({ id: row.id, archived: !row.archivedAt });
    toast(`${row.name} ${row.archivedAt ? 'restored' : 'archived'}.`);
  });
  await list.ready;
}

export const routes = [
  { path: '/customers', title: 'Customers', mount: mountCustomerList },
  { path: '/customers/:id', title: 'Customer', mount: mountCustomerDetail },
];
