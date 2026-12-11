/** One customer with their bookings, invoices and payments (SCREENS section 9). */
import { button } from '../../components/buttons.js';
import { banner } from '../../components/banner.js';
import { confirmDialog } from '../../components/dialog.js';
import { mountListPage } from '../../components/list-page.js';
import { openMenu } from '../../components/menu.js';
import { definitionList, panel } from '../../components/panel.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { statusLabel, statusPill } from '../../components/status.js';
import { MONEY_WIDTH } from '../../components/table.js';
import { tabs } from '../../components/tabs.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, formatDate, money } from '../../lib/format.js';
import { bookingColumns } from '../bookings/shared.js';
import { paymentColumns, reverseItem } from '../payments/index.js';
import { openCustomerDialog } from './customer-dialog.js';

const crumbs = (label) => [{ label: 'Customers', href: '#/customers' }, { label }];

export async function mountCustomerDetail(ctx) {
  const id = Number(ctx.params.id);
  let customer = null;
  ctx.setHeader({ title: 'Customer', breadcrumbs: crumbs('...') });
  ctx.main.replaceChildren(skeleton({ rows: 6, label: 'Loading the customer' }));

  const problems = h('div');
  const summary = h('div', { class: 'stack' });
  const newBooking = () => ctx.navigate(`/bookings/new?customer=${id}`);
  const open = (found) => ctx.navigate(`/customers/${found.id}`);

  /** Each tab is built once, with its own filters, and kept. */
  const hosts = new Map();
  const nested = (host, options) => mountListPage({ ...ctx, state: {}, query: {} }, { host, fixed: { customerId: id }, ...options });
  const builders = {
    bookings: (host) => nested(host, {
      noun: 'bookings', load: (query) => api.bookings.list(query), columns: bookingColumns({ customer: false }), rowHref: (row) => `#/bookings/${row.id}`,
      footer: ({ totals }) => ({ label: 'Total', cells: { total: money(totals.contractCents), owes: money(totals.owedCents) } }),
      empty: { icon: 'clipboard-list', title: 'No bookings for this customer yet', action: customer.archivedAt ? undefined : { label: 'New booking', icon: 'plus', onClick: newBooking } },
    }),
    invoices: (host) => nested(host, {
      noun: 'invoices', load: (query) => api.invoices.list(query), density: 'normal', rowHref: (row) => `#/invoices/${row.id}`,
      columns: [
        { key: 'number', label: 'Invoice', width: '110px', primary: true, cell: (row) => row.number },
        { key: 'date', label: 'Date', width: '120px', cell: (row) => formatDate(row.issueDate) },
        { key: 'booking', label: 'Booking', cell: (row) => h('span', { class: 'truncate' }, `${row.bookingRef}, ${row.eventName}`) },
        { key: 'total', label: 'Total', num: true, width: MONEY_WIDTH, cell: (row) => money(row.totalCents) },
        { key: 'status', label: 'Status', width: '110px', cell: (row) => statusLabel('invoice', row.isVoid ? 'void' : 'issued') },
      ],
      empty: { icon: 'file-text', title: 'No invoices for this customer yet', text: 'Invoices are issued from a booking.' },
    }),
    payments: (host) => nested(host, {
      noun: 'entries', load: (query) => api.payments.list(query), columns: paymentColumns({ customer: false }),
      rowMenuLabel: (row) => `Actions for ${row.ref}`, rowMenu: (row) => [reverseItem(row)],
      footer: ({ totals }) => ({ label: 'Total', cells: { amount: money(totals.netCents) } }),
      empty: { icon: 'banknote', title: 'No payments from this customer yet' },
    }),
  };
  const sections = tabs({
    label: 'Customer records', active: ctx.state.tab ?? 'bookings',
    items: [{ id: 'bookings', label: 'Bookings' }, { id: 'invoices', label: 'Invoices' }, { id: 'payments', label: 'Payments' }],
    onChange(tab, tabPanel) {
      ctx.state.tab = tab;
      if (!hosts.has(tab)) { const host = h('div'); hosts.set(tab, host); builders[tab](host); }
      tabPanel.replaceChildren(hosts.get(tab));
    },
  });
  let built = false;

  async function load() {
    try {
      customer = await api.customers.get({ id });
    } catch (error) {
      if (!ctx.isCurrent()) return;
      ctx.setHeader({ title: 'Customer', breadcrumbs: crumbs('Not found') });
      ctx.main.replaceChildren(h('div', { class: 'stretch' }, error.code === 'NOT_FOUND'
        ? emptyState({ icon: 'users', title: 'This customer could not be found', text: 'The record may have been deleted.', action: { label: 'Back to customers', onClick: () => ctx.navigate('/customers') } })
        : errorState({ title: 'Could not load this customer', details: detailsOf(error), onRetry: load })));
      built = false;
      return;
    }
    if (ctx.isCurrent()) paint();
  }

  function paint() {
    const isArchived = customer.archivedAt !== null;
    const more = button({ label: 'More', icon: 'ellipsis', 'aria-haspopup': 'menu', onClick: () => openMenu(more, [
      { label: isArchived ? 'Restore' : 'Archive', icon: isArchived ? 'archive-restore' : 'archive', onSelect: () => attempt(async () => {
        await api.customers.setArchived({ id, archived: !isArchived });
        toast(`${customer.name} ${isArchived ? 'restored' : 'archived'}.`);
        await load();
      }) },
      customer.canDelete
        ? { label: 'Delete', icon: 'trash-2', danger: true, onSelect: remove }
        : { label: 'Delete', icon: 'trash-2', disabled: true, reason: 'Customers with bookings can only be archived' },
    ], { align: 'end', label: 'More actions' }) });
    ctx.setHeader({
      title: customer.name, subtitle: `${customer.ref}, ${customer.phone}`, breadcrumbs: crumbs(customer.name),
      actions: [
        button({ label: 'Edit', icon: 'pencil', onClick: () => openCustomerDialog({ customer, onSaved: load, onOpenExisting: open }) }), more,
        ...(isArchived ? [] : [button({ label: 'New booking', icon: 'plus', variant: 'primary', title: 'New booking (Ctrl+N)', onClick: newBooking })]),
      ],
    });
    summary.replaceChildren(
      panel({ title: 'Summary', body: definitionList([
        ['Customer owes', h('strong', null, money(customer.owedCents))],
        ...(customer.creditCents > 0 ? [['In credit', money(customer.creditCents)]] : []),
        ['Bookings', count(customer.bookingCount)], ['Equipment out', customer.outQty > 0 ? `${count(customer.outQty)} units` : 'None'],
        ['Last event', customer.lastEventDate ? formatDate(customer.lastEventDate) : 'None'],
        ...(isArchived ? [['Record', statusPill('Archived')]] : []),
      ]) }),
      panel({ title: 'Contact', body: definitionList([
        ['Phone', customer.phone], ['Second phone', customer.phoneAlt], ['Address', h('span', { class: 'pre-line' }, customer.address || 'Not set')],
        ['Email', customer.email], ['Notes', customer.notes ? h('span', { class: 'pre-line' }, customer.notes) : ''],
      ]) }),
    );
    if (built) return;
    built = true;
    ctx.main.replaceChildren(problems, h('div', { class: 'page-cols page-cols--fill' }, h('div', { class: 'stack' }, sections.el, sections.panel), summary));
    sections.start();
  }

  async function attempt(action) {
    problems.replaceChildren();
    try { await action(); } catch (error) { problems.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: messageOf(error), dismissible: true })); }
  }

  async function remove() {
    const ok = await confirmDialog({ title: `Delete ${customer.name}?`, text: 'This customer has no bookings, so the record can be removed completely.', confirmLabel: 'Delete customer', danger: true });
    if (ok) await attempt(async () => { await api.customers.remove({ id }); toast(`${customer.name} deleted.`); await ctx.navigate('/customers'); });
  }

  ctx.shortcuts.set('new', () => { if (customer && !customer.archivedAt) newBooking(); });
  ctx.on('data-changed', load);
  await load();
}
