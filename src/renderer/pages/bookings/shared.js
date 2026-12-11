/** Cells and words that every page about bookings uses. Amounts come ready from the main process (F-08). */
import { definitionList } from '../../components/panel.js';
import { statusLabel } from '../../components/status.js';
import { MONEY_WIDTH } from '../../components/table.js';
import { h } from '../../lib/dom.js';
import { count, displayName, formatDate, formatDateRange, money, pluralize } from '../../lib/format.js';

/** What the customer owes, in words when it is not a debt. */
export function owesText({ status, outstandingCents, paymentStatus }) {
  if (status === 'draft') return '-';
  if (outstandingCents > 0) return money(outstandingCents);
  if (outstandingCents < 0) return `In credit ${money(-outstandingCents)}`;
  return paymentStatus === 'no_charge' ? 'Nothing to pay' : 'Paid';
}

/** A balance as a sentence: "Customer owes LKR 500.00". */
export function balanceSentence(outstandingCents) {
  if (outstandingCents > 0) return `Customer owes ${money(outstandingCents)}`;
  return outstandingCents < 0 ? `In credit ${money(-outstandingCents)}` : 'Paid in full';
}

/** Booking, equipment and payment stay separate facts. A part the booking does not have is left out. */
export function bookingLabels(booking) {
  const isDraft = booking.status === 'draft';
  return [
    statusLabel('booking', booking.displayStatus),
    booking.hasRental && !isDraft ? statusLabel('rental', booking.rentalStatus) : null,
    booking.isOverdue ? statusLabel('rental', 'overdue') : null,
    isDraft ? null : statusLabel('payment', booking.paymentStatus),
  ];
}

/** A long name wraps onto a second line (two at most) instead of being cut after a few letters. */
export const customerCell = (row) => h('span', { class: 'cell-stack' },
  h('span', { class: 'clamp-2', title: row.customerName }, row.customerName), row.customerPhone ? h('small', null, row.customerPhone) : null);

export const eventCell = (row) => h('span', { class: 'cell-stack' },
  h('span', { class: 'truncate', title: row.eventName }, row.eventName), h('small', null, formatDate(row.eventDate)));

/** Columns of a bookings table. `customer: false` on the page of one customer. */
export const bookingColumns = ({ customer = true } = {}) => [
  { key: 'ref', label: 'Booking', sort: 'ref', width: '92px', primary: true, cell: (row) => row.ref },
  ...(customer ? [{ key: 'customer', label: 'Customer', sort: 'customer', cell: customerCell }] : []),
  { key: 'event', label: 'Event', sort: 'event', cell: eventCell },
  ...(customer ? [{
    key: 'period', label: 'Equipment days', sort: 'period', width: '116px',
    cell: (row) => (row.dispatchDate ? h('span', { class: 'cell-wrap' }, formatDateRange(row.dispatchDate, row.returnDate)) : h('span', { class: 'is-muted' }, '-')),
  }] : []),
  { key: 'total', label: 'Total', sort: 'total', num: true, width: MONEY_WIDTH, cell: (row) => h('span', { class: row.status === 'cancelled' ? 'is-muted' : '' }, money(row.contractTotalCents)) },
  {
    key: 'owes', label: 'Customer owes', sort: 'owed', num: true, width: MONEY_WIDTH,
    cell: (row) => h('span', { class: ['cell-wrap', row.outstandingCents > 0 ? 'is-strong' : 'is-muted'] }, owesText(row)),
  },
  // Under 1600px wide the three facts share one column; from 1600px each has its own (SCREENS section 5). CSS shows one set.
  { key: 'status', label: 'Status', width: '186px', className: 'col-narrow', cell: (row) => h('span', { class: 'status-stack' }, bookingLabels(row)) },
  { key: 'bookingStatus', label: 'Booking', width: '120px', className: 'col-wide', cell: (row) => statusLabel('booking', row.displayStatus) },
  {
    key: 'equipment', label: 'Equipment', width: '132px', className: 'col-wide',
    cell: (row) => (row.hasRental && row.status !== 'draft'
      ? h('span', { class: 'status-stack' }, statusLabel('rental', row.rentalStatus), row.isOverdue ? statusLabel('rental', 'overdue') : null)
      : h('span', { class: 'is-muted' }, '-')),
  },
  { key: 'paymentStatus', label: 'Payment', width: '120px', className: 'col-wide', cell: (row) => (row.status === 'draft' ? h('span', { class: 'is-muted' }, '-') : statusLabel('payment', row.paymentStatus)) },
];

/**
 * What was charged after the booking was confirmed. `chargesCents` is not used here: it already contains the agreed
 * price (F-08), so showing both would count the price twice.
 */
/** Names of the charges and credits beside the agreed price. Credits lower what is owed. */
export const ADJUSTMENT_TEXT = {
  replacement_charge: 'Replacement charge', cancellation_charge: 'Cancellation charge', recovery_credit: 'Credit for a found item',
  price_credit: 'Price reduction', charge_credit: 'Charge reduced',
};
export const isCreditEntry = (entry) => entry.type.endsWith('_credit');

export const addedCharges = (booking) => [
  ['Replacement charges', booking.replacementCents], ['Cancellation charge', booking.cancellationCents],
].filter(([, cents]) => cents > 0);

/** For pickers that choose a booking: BK-1042, event, customer. */
export const bookingText = (row) => `${row.ref}, ${row.eventName}, ${row.customerName}`;

const cells = (tag, values, numeric) => values.map((value, index) => h(tag, { class: numeric.includes(index) ? 'num' : '', scope: tag === 'th' ? 'col' : undefined }, value));

/** A plain table inside a panel: a few lines that never need paging or sorting. */
export const simpleTable = ({ label, head, rows, numeric = [], foot = null, className = '' }) => h('div', { class: 'table-scroll' },
  h('table', { class: ['table', 'table--lines', className], 'aria-label': label },
    h('thead', null, h('tr', null, cells('th', head, numeric))),
    h('tbody', null, rows.map((row) => h('tr', null, cells('td', row, numeric)))),
    foot ? h('tfoot', null, h('tr', null, cells('td', foot, numeric))) : null));

/** F-10: an estimate for staff. A missing cost is said, never counted as free (PC-08). */
export function estimateList(estimate, revenueCents) {
  if (!estimate.costsComplete) return h('p', { class: 'form-note' }, `The cost is not set for ${pluralize(estimate.missingCosts, 'food item')}, so no profit is shown.`);
  return definitionList([
    ['Food price', money(revenueCents)], ['Estimated cost', money(estimate.costCents)], ['Estimated profit', money(estimate.profitCents)],
    ['Margin', estimate.marginPercent === null ? '-' : `${estimate.marginPercent}%`],
  ]);
}

export const itemSummary = (entries, quantityOf) => entries.map((line) => `${count(quantityOf(line))} ${displayName(line)}`).join(', ');
