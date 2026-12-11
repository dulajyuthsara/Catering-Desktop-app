/**
 * Invoices (SCREENS 17): bookings ready to bill, invoices issued, invoices void. The tabs have different columns, so each tab
 * is its own list page inside one tab control. Totals and balances come from the main process (F-08).
 * An invoice is not a payment: the page says so where staff could confuse them (F-09).
 */
import { mountListPage } from '../../components/list-page.js';
import { noticeSlot } from '../../components/notices.js';
import { statusLabel } from '../../components/status.js';
import { DATE_WIDTH, MONEY_WIDTH } from '../../components/table.js';
import { tabs } from '../../components/tabs.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { amount, formatDate, money } from '../../lib/format.js';
import { toBusinessDate } from '/shared/dates.js';
import { customerCell, owesText } from '../bookings/shared.js';
import { openVoidDialog } from './dialogs.js';
import { printDocument, savePdf } from './document.js';

const search = { type: 'search', key: 'search', label: 'Search invoices', placeholder: 'Search invoice number, customer or booking' };

const readyColumns = [
  { key: 'ref', label: 'Booking', width: '92px', primary: true, cell: (row) => row.ref },
  { key: 'customer', label: 'Customer', cell: customerCell },
  { key: 'event', label: 'Event date', width: DATE_WIDTH, cell: (row) => formatDate(row.eventDate) },
  { key: 'total', label: 'Total', num: true, width: MONEY_WIDTH, cell: (row) => money(row.billableCents) },
  { key: 'received', label: 'Received', num: true, width: MONEY_WIDTH, cell: (row) => money(row.receivedCents) },
  { key: 'owes', label: 'Customer owes', num: true, width: MONEY_WIDTH, cell: (row) => owesText(row) },
  { key: 'go', label: 'Action', width: '172px', className: 'cell-action', cell: (row) => h('a', { class: 'btn btn--secondary btn--sm', href: `#/invoices/preview/${row.id}` }, 'Preview invoice') },
];

const statusOf = (row) => (row.isVoid ? statusLabel('invoice', 'void') : statusLabel('invoice', row.invoiceStatus === 'outdated' ? 'outdated' : 'issued'));

const issuedColumns = (isVoidTab) => [
  { key: 'number', label: 'Invoice', sort: 'number', width: '118px', primary: true, cell: (row) => h('span', { class: 'cell-stack' }, h('span', null, row.number), row.kind === 'supplementary' ? h('small', null, `Adds to ${row.relatedNumber}`) : null) },
  { key: 'date', label: 'Date', sort: 'date', width: DATE_WIDTH, cell: (row) => formatDate(row.issueDate) },
  { key: 'booking', label: 'Booking', width: '92px', cell: (row) => h('a', { href: `#/bookings/${row.bookingId}` }, row.bookingRef) },
  { key: 'customer', label: 'Customer', sort: 'customer', cell: (row) => customerCell(row) },
  { key: 'total', label: 'Total', sort: 'total', num: true, width: MONEY_WIDTH, cell: (row) => money(row.totalCents) },
  {
    key: 'owes', label: 'Customer owes', num: true, width: '180px',
    cell: (row) => h('span', { class: 'cell-stack num' }, h('span', null, owesText({ status: 'confirmed', ...row })), h('small', null, `Received ${amount(row.receivedCents)}`)),
  },
  {
    key: 'status', label: isVoidTab ? 'Void' : 'Status', width: isVoidTab ? '220px' : '150px',
    cell: (row) => h('span', { class: 'cell-stack' }, statusOf(row), row.isVoid ? h('small', { class: 'truncate', title: row.voidReason }, `${formatDate(toBusinessDate(new Date(row.voidedAt)))}: ${row.voidReason}`) : null),
  },
];

export async function mountInvoices(ctx) {
  ctx.setHeader({ title: 'Invoices' });
  const notices = noticeSlot();
  const first = ['ready', 'issued', 'void'].includes(ctx.query.view) ? ctx.query.view : ctx.state.tab ?? 'ready';
  let stops = [];
  let live = null;
  ctx.state.byTab ??= {};

  function mountTab(id, panel) {
    stops.forEach((stop) => stop());
    stops = [];
    ctx.state.tab = id;
    // Each tab keeps its own filters. The old tab stops listening, so it never reloads in the background.
    const mine = Object.create(ctx);
    mine.state = (ctx.state.byTab[id] ??= {});
    mine.query = {};
    mine.isCurrent = () => ctx.isCurrent() && live === mine;
    mine.on = (name, handler) => { const stop = ctx.on(name, handler); stops.push(stop); return stop; };
    live = mine;
    const isReady = id === 'ready';
    const list = mountListPage(mine, {
      host: panel, noun: isReady ? 'bookings' : 'invoices', label: isReady ? 'Bookings ready to bill' : 'Invoices', density: 'two-line',
      rowKey: (row) => row.id, filters: [{ ...search, placeholder: isReady ? 'Search customer, phone or booking number' : search.placeholder }, ...(isReady ? [] : [{ type: 'dates', from: 'from', to: 'to', label: 'Dates' }])],
      load: isReady ? (query) => api.bookings.list({ ...query, view: 'ready' }) : (query) => api.invoices.list({ ...query, view: id }),
      columns: isReady ? readyColumns : issuedColumns(id === 'void'),
      rowHref: isReady ? (row) => `#/invoices/preview/${row.id}` : (row) => `#/invoices/${row.id}`,
      ...(isReady ? {} : {
        rowMenuLabel: (row) => `Actions for ${row.number}`,
        rowMenu: (row) => [
          { label: 'View', icon: 'file-text', onSelect: () => ctx.navigate(`/invoices/${row.id}`) },
          { label: 'Print', icon: 'printer', onSelect: () => printDocument({ kind: 'invoice', id: row.id }, notices) },
          { label: 'Save as PDF', icon: 'file-down', onSelect: () => savePdf({ kind: 'invoice', id: row.id }, notices) },
          ...(row.isVoid ? [] : [
            ...(row.kind === 'standard' ? [
              { label: 'Add supplementary invoice', icon: 'plus', onSelect: () => ctx.navigate(`/invoices/preview/${row.bookingId}?supplements=${row.id}`) },
              { label: 'Revise invoice', icon: 'pencil', onSelect: () => ctx.navigate(`/invoices/preview/${row.bookingId}?replaces=${row.id}`) }] : []),
            { separator: true },
            { label: 'Void invoice', icon: 'x', danger: true, onSelect: () => openVoidDialog({ invoice: row, onSaved: () => list.reload({ silent: true }) }) },
          ]),
        ],
        footer: ({ totals }) => ({ label: id === 'void' ? 'Void invoices are not counted' : 'Total invoiced', cells: { total: id === 'void' ? '' : money(totals.invoicedCents) } }),
      }),
      empty: isReady
        ? { icon: 'file-text', title: 'Nothing to bill', text: 'Confirmed bookings without an invoice show here.' }
        : { icon: 'file-text', title: id === 'void' ? 'No void invoices' : 'No invoices yet', text: id === 'void' ? 'An invoice that was voided stays here.' : 'Invoices you issue show here. Start from "Ready to bill".' },
    });
    return list;
  }

  const control = tabs({
    label: 'Invoice lists', active: first,
    items: [{ id: 'ready', label: 'Ready to bill' }, { id: 'issued', label: 'Issued' }, { id: 'void', label: 'Void' }],
    onChange: (id, panel) => mountTab(id, panel),
  });
  const paintCounts = async () => {
    const counts = await api.invoices.counts().catch(() => null);
    if (!counts || !ctx.isCurrent()) return;
    control.setCount('ready', counts.ready); control.setCount('issued', counts.issued); control.setCount('void', counts.void);
  };
  ctx.main.replaceChildren(h('div', { class: 'list-page' }, notices.el,
    h('p', { class: 'form-note' }, 'An invoice is a bill, not a payment. Only payments you record count as money received.'), control.el, control.panel));
  control.start();
  ctx.on('data-changed', paintCounts);
  paintCounts();
}
