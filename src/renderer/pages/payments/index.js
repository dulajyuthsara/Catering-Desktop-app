/** Payments (SCREENS section 18): every entry of money received and returned. Entries are never edited. */
import { PAYMENT_METHODS } from '/shared/constants.js';
import { button } from '../../components/buttons.js';
import { mountListPage, optionsOf } from '../../components/list-page.js';
import { DATE_WIDTH, MONEY_WIDTH } from '../../components/table.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { formatDate, formatDateRange, money } from '../../lib/format.js';
import { openPaymentDialog, openRefundDialog, openReverseDialog } from './dialogs.js';

const TYPE_TEXT = { payment: 'Payment', refund: 'Refund', payment_reversal: 'Payment reversed', refund_reversal: 'Refund reversed' };

/** "Cheque 001122, Test Bank" or the transfer reference. */
const stateText = (row) => (row.reversedById ? `Reversed by ${row.reversedByRef}` : row.reversesRef ? `Reverses ${row.reversesRef}` : null);
const referenceText = (row) => (row.method === 'cheque' ? [row.chequeNumber, row.chequeBank].filter(Boolean).join(', ') : row.reference);

const twoLines = (first, second) => h('span', { class: 'cell-stack' }, h('span', null, first), second ? h('small', { class: 'truncate', title: second }, second) : null);

/** Columns shared with the customer page and the booking page. */
export const paymentColumns = ({ booking = true, customer = true } = {}) => [
  { key: 'date', label: 'Date', sort: 'date', width: DATE_WIDTH, cell: (row) => formatDate(row.entryDate) },
  { key: 'ref', label: 'Entry', width: '96px', cell: (row) => row.ref },
  ...(booking ? [{ key: 'booking', label: 'Booking', sort: 'booking', width: '92px', cell: (row) => h('a', { href: `#/bookings/${row.bookingId}` }, row.bookingRef) }] : []),
  ...(customer ? [{ key: 'customer', label: 'Customer', sort: 'customer', cell: (row) => h('a', { class: 'truncate', href: `#/customers/${row.customerId}` }, row.customerName) }] : []),
  // "Recorded" is true of every entry, so only a reversal is worth a second line.
  { key: 'type', label: 'Type', width: '160px', cell: (row) => twoLines(TYPE_TEXT[row.type], stateText(row)) },
  { key: 'method', label: 'Method', cell: (row) => twoLines(PAYMENT_METHODS[row.method], referenceText(row)) },
  { key: 'amount', label: 'Amount', sort: 'amount', num: true, width: MONEY_WIDTH, cell: (row) => h('span', { class: row.reversedById ? 'is-muted' : '' }, money(row.signedCents)) },
];

/** A reversal, and an entry that has one, cannot be reversed again. */
export const reverseItem = (entry, onSaved) => (entry.reversedById || entry.reversesId
  ? { label: 'Reverse', icon: 'undo-2', disabled: true, reason: entry.reversesId ? 'This is a reversal' : 'Already reversed' }
  : { label: entry.type === 'refund' ? 'Reverse refund' : 'Reverse payment', icon: 'undo-2', danger: true, onSelect: () => openReverseDialog({ entry, onSaved }) });

/** The totals follow the filters, so say which dates they cover. */
const scopeText = ({ from, to }) => {
  if (from && to) return formatDateRange(from, to);
  if (from) return `From ${formatDate(from)}`;
  if (to) return `Up to ${formatDate(to)}`;
  return 'All dates';
};

async function mountPayments(ctx) {
  const record = () => openPaymentDialog();
  ctx.setHeader({
    title: 'Payments',
    actions: [
      button({ label: 'Record refund', onClick: () => openRefundDialog() }),
      button({ label: 'Record payment', icon: 'plus', variant: 'primary', title: 'Record payment (Ctrl+N)', onClick: record }),
    ],
  });
  const list = mountListPage(ctx, {
    noun: 'entries', label: 'Payments', onNew: record,
    filters: [
      { type: 'search', key: 'search', label: 'Search payments', placeholder: 'Search customer, booking or reference' },
      { type: 'dates', from: 'from', to: 'to', label: 'Dates' },
      { type: 'select', key: 'method', label: 'Method', any: 'Any method', options: optionsOf(PAYMENT_METHODS) },
      { type: 'select', key: 'type', label: 'Type', any: 'All types', options: [{ value: 'payments', label: 'Payments' }, { value: 'refunds', label: 'Refunds' }, { value: 'reversals', label: 'Reversals' }] },
    ],
    load: (query) => api.payments.list(query),
    columns: paymentColumns(),
    rowMenuLabel: (row) => `Actions for ${row.ref}`,
    rowMenu: (row) => [
      { label: 'Open booking', icon: 'clipboard-list', onSelect: () => ctx.navigate(`/bookings/${row.bookingId}`) },
      reverseItem(row),
    ],
    footer: ({ totals }) => ({
      label: h('span', { class: 'cell-stack' }, h('span', null, 'Totals'), h('small', null, scopeText(ctx.state))),
      cells: {
        // The words may wrap, an amount never: in a narrow column a long amount lost its last digits.
        customer: h('span', { class: 'cell-stack' },
          h('small', null, 'Payments received ', h('span', { class: 'nowrap' }, money(totals.receivedCents))),
          h('small', null, 'Refunds paid ', h('span', { class: 'nowrap' }, money(totals.refundedCents)))),
        amount: h('span', { class: 'cell-stack cell-stack--end' }, h('small', null, 'Net received'), h('span', null, money(totals.netCents))),
      },
    }),
    empty: { icon: 'banknote', title: 'No payments yet', text: 'Payments you record appear here.', action: { label: 'Record payment', icon: 'plus', onClick: record } },
  });
  await list.ready;
}

export const routes = [{ path: '/payments', title: 'Payments', mount: mountPayments }];
