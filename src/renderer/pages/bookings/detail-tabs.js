/** Equipment trips, money and history of one booking. */
import { button } from '../../components/buttons.js';
import { rowMenuButton } from '../../components/menu.js';
import { namePairText } from '../../components/name-pair.js';
import { panel } from '../../components/panel.js';
import { emptyState } from '../../components/states.js';
import { statusLabel, statusPill } from '../../components/status.js';
import { dataTable } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { quantityField } from '../../components/fields.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, formatDate, formatTime, formatTimestamp, money } from '../../lib/format.js';
import { openNoteDialog } from '../invoices/document.js';
import { openChargeCreditDialog, openFormDialog, openPaymentDialog, openRefundDialog, reasonField } from '../payments/dialogs.js';
import { paymentColumns, reverseItem } from '../payments/index.js';
import { ADJUSTMENT_TEXT, addedCharges, balanceSentence, isCreditEntry, itemSummary, simpleTable } from './shared.js';

const sum = (lines, read) => lines.reduce((total, line) => total + read(line), 0);

/** What a trip says now: the trip itself plus every correction that points to it (I-08). */
function currentLines(trip, trips, keys) {
  const entries = [trip, ...trips.filter((other) => other.correctsTripId === trip.id)].flatMap((entry) => entry.lines);
  return [...Map.groupBy(entries, (line) => line.bookingItemId).values()].map((lines) => ({
    ...lines[0], ...Object.fromEntries(keys.map((key) => [key, sum(lines, (line) => line[key])])),
  }));
}

/** The form sends what the trip should have said. The main process works out the difference and adds it as a linked entry. */
export function openCorrectionDialog({ kind, trip, trips, onSaved }) {
  const isReturn = kind === 'return';
  const keys = isReturn ? ['goodQty', 'damagedQty'] : ['quantity'];
  const labels = { goodQty: 'Good', damagedQty: 'Damaged', quantity: 'Sent' };
  const lines = currentLines(trip, trips, keys);
  const inputs = lines.map((line) => Object.fromEntries(keys.map((key) => [key, quantityField({
    name: `${line.bookingItemId}.${key}`, label: labels[key], value: line[key], required: 'Enter a number. Use 0 for none.',
  })])));
  const reason = reasonField({ required: 'Reason is missing. Say what was wrong.' });
  return openFormDialog({
    title: `Correct ${trip.ref}`, saveLabel: 'Save correction', onSaved,
    fields: { ...Object.fromEntries(inputs.flatMap((entry, index) => keys.map((key) => [`${index}.${key}`, entry[key]]))), reason },
    intro: [h('p', null, 'Enter what the trip should have said. The original stays in the records and a linked correction is added.')],
    layout: h('div', { class: 'stack' },
      h('div', { class: 'correction-lines' }, lines.map((line, index) => h('div', { class: 'correction-line' }, h('span', null, namePairText(line)), keys.map((key) => inputs[index][key].el)))), reason.el),
    submit: async (_values, requestId) => {
      const result = await api.rentals[isReturn ? 'correctReturn' : 'correctDispatch']({
        requestId, tripId: trip.id, reason: reason.get(),
        lines: lines.map((line, index) => ({ lineId: line.bookingItemId, ...Object.fromEntries(keys.map((key) => [key, inputs[index][key].get()])) })),
      });
      toast(`${trip.ref} corrected.`);
      return result;
    },
  });
}

/** Trips of one kind as a list. Also used on the send-out and collection pages. */
export function tripList({ kind, trips, canCorrect, onPrintNote }) {
  const isReturn = kind === 'return';
  const quantityOf = isReturn ? (line) => line.goodQty + line.damagedQty : (line) => line.quantity;
  return h('ul', { class: 'trip-list' }, trips.map((trip) => {
    const isCorrection = trip.correctsTripId !== null;
    const damaged = isReturn ? sum(trip.lines, (line) => line.damagedQty) : 0;
    const menu = isCorrection ? [] : [
      ...(isReturn || !onPrintNote ? [] : [{ label: 'Print dispatch note', icon: 'printer', onSelect: () => onPrintNote(trip) }]),
      ...(canCorrect ? [{ label: 'Correct this trip', icon: 'pencil', onSelect: () => openCorrectionDialog({ kind, trip, trips }) }] : []),
    ];
    return h('li', { class: ['trip', isCorrection ? 'trip--correction' : ''] },
      h('div', { class: 'trip__main' },
        h('strong', null, isCorrection ? `${trip.ref}, corrects ${trip.correctsRef}` : trip.ref),
        h('span', null, `${formatDate(trip.tripDate)}${trip.tripTime ? `, ${formatTime(trip.tripTime)}` : ''}`),
        h('span', { class: 'is-muted' }, [trip.responsiblePerson, trip.vehicle].filter(Boolean).join(', ') || `Recorded by ${trip.operator}`)),
      h('div', { class: 'trip__lines' }, itemSummary(trip.lines.filter((line) => quantityOf(line) !== 0), quantityOf) || 'Nothing on this trip',
        damaged > 0 ? h('span', null, ` (${count(damaged)} damaged)`) : null,
        [trip.reason, trip.notes].filter(Boolean).map((text) => h('small', { class: 'is-muted' }, text))),
      trip.isFinalCollection ? statusPill('Last collection', 'info') : null,
      menu.length > 0 ? rowMenuButton(`Actions for ${trip.ref}`, () => menu) : null);
  }));
}

export function tripsTab(host, { booking, ctx }) {
  const { dispatches, returns } = booking.trips;
  if (!booking.hasRental) { host.append(emptyState({ icon: 'package', title: 'No equipment on this booking' })); return; }
  const go = (label, path) => button({ label, size: 'sm', onClick: () => ctx.navigate(path) });
  host.append(h('div', { class: 'stack' },
    panel({
      title: 'Sent out', flush: true, actions: booking.actions.dispatch ? [go('Send out', `/rentals/dispatch/${booking.id}`)] : [],
      body: dispatches.length > 0 ? tripList({ kind: 'dispatch', trips: dispatches, canCorrect: booking.actions.correctTrips, onPrintNote: (trip) => openNoteDialog(trip.id, trip.ref) })
        : h('p', { class: 'panel__note' }, 'Nothing has been sent out yet.'),
    }),
    panel({
      title: 'Collected', flush: true, actions: booking.actions.collect ? [go('Collect back', `/rentals/returns/${booking.id}`)] : [],
      body: returns.length > 0 ? tripList({ kind: 'return', trips: returns, canCorrect: booking.actions.correctTrips })
        : h('p', { class: 'panel__note' }, 'Nothing has been collected yet.'),
    }),
    booking.losses.length > 0 ? panel({
      title: 'Missing, damaged and lost', flush: true, actions: [go('Open Missing & damaged', `/rentals/losses?search=${encodeURIComponent(booking.ref)}`)],
      body: simpleTable({
        label: 'Missing, damaged and lost', head: ['Record', 'Item', 'What', 'Quantity', 'Reported', 'Return or pay by', 'Charge'], numeric: [3],
        rows: booking.losses.map((loss) => [
          loss.ref, namePairText(loss), statusLabel('loss', loss.type), count(loss.quantity), formatDate(loss.reportedOn), loss.deadlineOn ? formatDate(loss.deadlineOn) : '-',
          loss.type === 'missing' ? '-' : statusLabel('charge', loss.chargeStatus),
        ]),
      }),
    }) : null));
}

/** A credit on a charge names the charge. An incident entry says what it was for. */
const entryText = (entry) => {
  if (entry.type === 'charge_credit') return `${ADJUSTMENT_TEXT.charge_credit}: ${entry.creditsRef}`;
  return `${ADJUSTMENT_TEXT[entry.type]}${entry.lossRef ? `: ${entry.quantity} ${entry.description}` : ''}`;
};
/** A charge can be reduced, in part or in full, while some of it is still charged. */
const reduceButton = (booking, entry) => (entry.openCents > 0 ? button({
  label: 'Reduce charge', variant: 'quiet', size: 'sm', 'aria-label': `Reduce charge ${entry.ref}`,
  onClick: () => openChargeCreditDialog({ booking, charge: entry }),
}) : '');

export function moneyTab(host, { booking }) {
  if (booking.status === 'draft') { host.append(emptyState({ icon: 'banknote', title: 'No money on a draft', text: 'Confirm the booking first. Payments can be recorded right after that.' })); return; }
  const payments = dataTable({
    label: 'Payments of this booking', columns: paymentColumns({ booking: false, customer: false }).map((column) => ({ ...column, sort: undefined })),
    rowMenuLabel: (row) => `Actions for ${row.ref}`, rowMenu: (row) => [reverseItem(row)],
  });
  if (booking.payments.length > 0) payments.setRows(booking.payments, { footer: { label: 'Total', cells: { amount: money(booking.receivedCents) } } });
  else payments.setEmpty(h('p', { class: 'form-note table-note' }, h('strong', null, 'No payments yet. '), 'An advance is not required.'));
  host.append(h('div', { class: 'stack' },
    h('div', { class: 'money-strip' },
      [['Agreed price', booking.priceCents], ...addedCharges(booking), ...(booking.creditsCents > 0 ? [['Credits', booking.creditsCents]] : []), ['To pay', booking.billableCents], ['Received', booking.receivedCents]]
        .map(([label, cents]) => h('div', null, h('span', null, label), h('strong', { class: 'num' }, money(cents)))),
      h('div', { class: booking.outstandingCents > 0 ? 'is-owed' : '' }, h('span', null, 'Balance'), h('strong', null, booking.paymentStatus === 'no_charge' ? 'Nothing to pay' : balanceSentence(booking.outstandingCents)))),
    panel({
      title: 'Payments and refunds', flush: true, className: 'panel--table', body: payments.el,
      actions: [
        ...(booking.actions.refund ? [button({ label: 'Record refund', size: 'sm', onClick: () => openRefundDialog({ booking }) })] : []),
        ...(booking.actions.recordPayment ? [button({ label: 'Record payment', size: 'sm', onClick: () => openPaymentDialog({ booking }) })] : []),
      ],
    }),
    panel({
      title: 'Charges and credits after confirming', flush: true,
      body: booking.adjustments.length === 0 ? h('p', { class: 'panel__note' }, 'None.') : simpleTable({
        label: 'Charges and credits', head: ['Date', 'Entry', 'What', 'Reason', 'Invoice', 'Amount', h('span', { class: 'sr-only' }, 'Action')], numeric: [5],
        rows: booking.adjustments.map((entry) => [
          formatDate(entry.entryDate), entry.ref, entryText(entry), entry.reason, entry.invoiceNumber ?? 'Not billed',
          isCreditEntry(entry) ? `Less ${money(entry.amountCents)}` : money(entry.amountCents), reduceButton(booking, entry),
        ]),
      }),
    }),
    panel({
      title: 'Invoices', flush: true, actions: booking.actions.issueInvoice ? [h('a', { class: 'btn btn--secondary btn--sm', href: `#/invoices/preview/${booking.id}` }, 'Preview invoice')] : [],
      body: booking.invoices.length === 0 ? h('p', { class: 'panel__note' }, 'No invoice yet. An invoice is not a payment: only recorded payments count as income.') : simpleTable({
        label: 'Invoices', head: ['Invoice', 'Date', 'Kind', 'Status', 'Total'], numeric: [4],
        rows: booking.invoices.map((invoice) => [
          h('a', { href: `#/invoices/${invoice.id}` }, invoice.number), formatDate(invoice.issueDate), invoice.kind === 'supplementary' ? `Adds to ${invoice.relatedNumber}` : 'Invoice',
          statusLabel('invoice', invoice.isVoid ? 'void' : 'issued'), money(invoice.totalCents),
        ]),
      }),
    })));
}

export function historyTab(host, { booking }) {
  host.append(h('ol', { class: 'timeline' }, booking.history.map((entry) => h('li', null,
    h('span', { class: 'timeline__when' }, formatTimestamp(entry.createdAt)),
    h('div', null, h('p', null, entry.summary), entry.reason ? h('p', { class: 'is-muted' }, `Reason: ${entry.reason}`) : null),
    h('span', { class: 'is-muted' }, entry.operator)))));
}
