/**
 * Record payment, record refund, reduce a charge, reverse an entry. Used by Payments and by the booking page.
 * An advance is a payment like any other (Q18, F-12). Nothing posted is edited: a mistake gets a reversal (F-06).
 */
import { PAYMENT_METHODS } from '/shared/constants.js';
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { checkField, dateField, moneyField, segmentedField, textareaField, textField } from '../../components/fields.js';
import { combobox } from '../../components/pickers.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { createForm } from '../../lib/form.js';
import { formatDate, money } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { balanceSentence, bookingText } from '../bookings/shared.js';

export const REASON_HINT = 'Saved in the activity log with your name.';
export const reasonField = ({ hint = REASON_HINT, required = 'Reason is missing. Say why, in a few words.', label = 'Reason' } = {}) => textareaField({
  name: 'reason', label, hint, required, rows: 2, maxLength: 400,
});

/** The frame every money dialog shares: fields, one action, a guard for typed input. */
export function openFormDialog({ title, size = 'md', fields, intro = [], layout, saveLabel, cancelLabel = 'Close', danger = false, ...options }) {
  const form = createForm({
    fields, ...options,
    onSaved: async (result) => { form.unwatch(); dialog.close(result); await options.onSaved?.(result); },
  });
  const save = button({ label: saveLabel, variant: danger ? 'danger' : 'primary', type: 'submit' });
  form.setButton(save);
  const dialog = openDialog({
    title, size, onSubmit: () => form.submit(), dirty: () => form.isDirty(),
    body: [form.slot, ...intro, layout ?? h('div', { class: 'stack' }, Object.values(fields).map((field) => field.el))],
    footer: [button({ label: cancelLabel, onClick: () => dialog.requestClose() }), save],
  });
  form.bindKeys(dialog.element);
  form.watch();
  dialog.closed.then(() => form.unwatch());
  return { form, dialog };
}

/** A booking picker. `filter` keeps the bookings for which the action is possible. */
function bookingPicker({ filter, emptyText }) {
  return combobox({
    name: 'bookingId', label: 'Booking', required: 'Booking is missing. Search for the customer or the booking number.',
    placeholder: 'Type a name, phone or booking number', optionKey: (row) => row.id, optionText: bookingText, emptyText,
    search: async (search) => (await api.bookings.list({ search, pageSize: 20 })).rows.filter(filter).slice(0, 8),
    renderOption: (row) => h('span', { class: 'cell-stack' }, h('span', null, bookingText(row)), h('small', null, `${formatDate(row.eventDate)}. ${balanceSentence(row.outstandingCents)}`)),
  });
}

const fixedBooking = (booking) => h('p', { class: 'dialog-subject' }, h('strong', null, booking.ref), ` ${booking.eventName}, ${booking.customerName}`);
const methodField = () => segmentedField({
  name: 'method', label: 'Method', value: 'cash', required: 'Choose how it was paid.',
  options: Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label })),
});
const todayField = (label) => dateField({ name: 'entryDate', label, value: session.today, required: 'Date is missing. Choose the day the money moved.' });
/** The same rule as the main process: a cancelled booking may still owe a charge, or money after a returned cheque. */
const canPay = (row) => ['confirmed', 'completed'].includes(row.status) || (row.status === 'cancelled' && row.outstandingCents > 0);

/**
 * @param {{booking?: object, onSaved?: (result: object) => void}} options  `booking` as in the list or the booking page
 */
export function openPaymentDialog({ booking = null, onSaved } = {}) {
  let chosen = booking;
  let extraCents = 0;
  const picker = booking ? null : bookingPicker({ filter: canPay, emptyText: (query) => `No confirmed booking found for "${query}".` });
  const amountCents = moneyField({ name: 'amountCents', label: 'Amount received', large: true, allowZero: false, required: 'Amount is missing. Enter the amount received.' });
  const method = methodField();
  const reference = textField({ name: 'reference', label: 'Transfer reference', optional: true, maxLength: 120 });
  const whenCheque = (message) => ({ validate: (value) => (method.get() === 'cheque' && value.trim() === '' ? message : null) });
  const chequeNumber = textField({ name: 'chequeNumber', label: 'Cheque number', maxLength: 40, ...whenCheque('Cheque number is missing. Enter the number written on the cheque.') });
  const chequeBank = textField({ name: 'chequeBank', label: 'Bank', maxLength: 120, ...whenCheque('Bank is missing. Enter the bank of the cheque.') });
  const keepExtra = checkField({ name: 'keepExtra', label: '' });
  const notes = textareaField({ name: 'notes', label: 'Notes', optional: true, rows: 2, maxLength: 2000 });

  const owes = h('div', { class: 'balance-line' });
  const after = h('p', { class: 'field-note', 'aria-live': 'polite' });
  const extraBox = h('div', { hidden: true });
  function paint() {
    const amount = amountCents.get();
    owes.replaceChildren(...(chosen ? [h('strong', null, balanceSentence(chosen.outstandingCents)),
      chosen.outstandingCents > 0 ? button({ label: 'Use this amount', variant: 'quiet', size: 'sm', onClick: () => { amountCents.reset(chosen.outstandingCents); paint(); } }) : ''] : []));
    after.textContent = chosen && amount ? `After this payment: ${balanceSentence(chosen.outstandingCents - amount)}.` : '';
    extraCents = chosen && amount ? Math.max(0, amount - Math.max(0, chosen.outstandingCents)) : 0;
    extraBox.hidden = extraCents === 0;
    if (extraCents > 0) {
      keepExtra.el.querySelector('.check__text').textContent = `Keep the extra ${money(extraCents)} as credit on this booking`;
      extraBox.replaceChildren(banner({ tone: 'warning', text: `This is ${money(extraCents)} more than the customer owes.` }), keepExtra.el);
    } else keepExtra.reset(false);
    reference.el.hidden = method.get() !== 'bank_transfer';
    chequeNumber.el.hidden = method.get() !== 'cheque';
    chequeBank.el.hidden = method.get() !== 'cheque';
  }
  picker?.onChange(() => { chosen = picker.get(); paint(); });
  amountCents.onChange(paint);
  method.onChange(paint);

  const fields = { ...(picker ? { bookingId: picker } : {}), amountCents, entryDate: todayField('Date received'), method, reference, chequeNumber, chequeBank, keepExtra, notes };
  const opened = openFormDialog({
    title: 'Record payment', fields, saveLabel: 'Record payment', onSaved,
    intro: booking ? [fixedBooking(booking)] : [],
    layout: h('div', { class: 'form-grid' },
      picker ? h('div', { class: 'full' }, picker.el) : null, h('div', { class: 'full' }, owes),
      h('div', null, amountCents.el, after), fields.entryDate.el, h('div', { class: 'full' }, extraBox),
      h('div', { class: 'full' }, method.el), reference.el, chequeNumber.el, chequeBank.el, h('div', { class: 'full' }, notes.el)),
    validate: (values) => ({
      ...(values.entryDate > session.today ? { entryDate: 'Date cannot be in the future.' } : {}),
      ...(extraCents > 0 && !values.keepExtra ? { keepExtra: 'Tick the box to keep the extra as credit, or enter a smaller amount.' } : {}),
    }),
    submit: async (values, requestId) => {
      const isCheque = values.method === 'cheque';
      const result = await api.payments.record({
        requestId, bookingId: chosen.id, amountCents: values.amountCents, entryDate: values.entryDate, method: values.method,
        reference: values.method === 'bank_transfer' ? values.reference : '', chequeNumber: isCheque ? values.chequeNumber : '',
        chequeBank: isCheque ? values.chequeBank : '', notes: values.notes, keepExtra: values.keepExtra,
      });
      toast(`Payment of ${money(values.amountCents)} recorded for ${result.bookingRef}. ${balanceSentence(result.outstandingCents)}.`);
      return result;
    },
    // The balance changed since this dialog opened: show the new one and let staff decide again.
    onRefused: (error) => {
      if (error.code !== 'OVERPAYMENT') return false;
      api.bookings.get({ id: chosen.id }).then((fresh) => { chosen = fresh; paint(); });
      return false;
    },
  });
  paint();
  return opened;
}

/** FN-01: money handed back does not change the price. PC-27: there is no price reduction after confirmation. */
export function openRefundDialog({ booking = null, onSaved } = {}) {
  let chosen = booking;
  const picker = booking ? null : bookingPicker({ filter: (row) => row.receivedCents > 0, emptyText: (query) => `No booking with money received found for "${query}".` });
  const held = h('div', { class: 'balance-line' });
  const paint = () => held.replaceChildren(...(chosen ? [h('strong', null, `Received ${money(chosen.receivedCents)}`), ` ${balanceSentence(chosen.outstandingCents)}`] : []));
  picker?.onChange(() => { chosen = picker.get(); paint(); });
  const fields = {
    ...(picker ? { bookingId: picker } : {}),
    amountCents: moneyField({ name: 'amountCents', label: 'Amount paid back', large: true, allowZero: false, required: 'Amount is missing. Enter the amount you pay back.' }),
    entryDate: todayField('Date paid back'), method: methodField(),
    reference: textField({ name: 'reference', label: 'Reference', optional: true, maxLength: 120, hint: 'Transfer reference or cheque number.' }),
    reason: reasonField(),
  };
  const opened = openFormDialog({
    title: 'Record refund', fields, saveLabel: 'Record refund', onSaved,
    intro: [...(booking ? [fixedBooking(booking)] : []), h('p', { class: 'form-note' }, 'A refund is money you pay back to the customer. The price stays the same, so what the customer owes goes up by this amount.')],
    layout: h('div', { class: 'form-grid' },
      picker ? h('div', { class: 'full' }, picker.el) : null, h('div', { class: 'full' }, held),
      fields.amountCents.el, fields.entryDate.el, h('div', { class: 'full' }, fields.method.el), h('div', { class: 'full' }, fields.reference.el),
      h('div', { class: 'full' }, fields.reason.el)),
    validate: (values) => ({
      ...(values.entryDate > session.today ? { entryDate: 'Date cannot be in the future.' } : {}),
      ...(chosen && values.amountCents > chosen.receivedCents ? { amountCents: `Refund is more than the ${money(chosen.receivedCents)} received. Enter a smaller amount.` } : {}),
    }),
    submit: async (values, requestId) => {
      const result = await api.payments.refund({
        requestId, bookingId: chosen.id, amountCents: values.amountCents, entryDate: values.entryDate, method: values.method,
        reference: values.reference, notes: '', reason: values.reason,
      });
      toast(`Refund of ${money(values.amountCents)} recorded for ${result.bookingRef}. ${balanceSentence(result.outstandingCents)}.`);
      return result;
    },
  });
  paint();
  return opened;
}

/**
 * Takes back part or all of one replacement or cancellation charge, for example a wrong price or goodwill.
 * The charge stays in the records and a linked credit is added (F-06). No money is paid back.
 */
export function openChargeCreditDialog({ booking, charge, onSaved }) {
  return openFormDialog({
    title: `Reduce charge ${charge.ref}`, saveLabel: 'Reduce charge', onSaved,
    intro: [
      fixedBooking(booking),
      h('p', { class: 'form-note' }, `${charge.description}: ${money(charge.amountCents)} charged, of which ${money(charge.openCents)} still counts. The charge stays in the records and a credit is added beside it. No money is paid back.`),
    ],
    fields: {
      amountCents: moneyField({ name: 'amountCents', label: 'Reduce by', value: charge.openCents, allowZero: false, required: 'Amount is missing. Enter how much less the customer pays for this charge.' }),
      reason: reasonField({ hint: `For example: wrong price, or goodwill. ${REASON_HINT}` }),
    },
    validate: (values) => (values.amountCents > charge.openCents
      ? { amountCents: `Only ${money(charge.openCents)} of this charge still counts. Enter that or less.` } : {}),
    submit: async (values, requestId) => {
      const result = await api.payments.creditCharge({ requestId, adjustmentId: charge.id, ...values });
      toast(`${charge.ref} reduced by ${money(values.amountCents)}. ${balanceSentence(result.outstandingCents)}.`);
      return result;
    },
  });
}

/** F-06: for typing mistakes and returned cheques. The entry stays in the records, marked Reversed. */
export function openReverseDialog({ entry, onSaved }) {
  const isRefund = entry.type === 'refund';
  const cheque = entry.chequeNumber ? ` ${entry.chequeNumber}` : '';
  return openFormDialog({
    title: isRefund ? 'Reverse this refund?' : 'Reverse this payment?', size: 'sm', danger: true,
    saveLabel: isRefund ? 'Reverse refund' : 'Reverse payment', cancelLabel: 'Not yet', onSaved,
    intro: [h('p', { class: 'dialog__text' }, `${money(entry.amountCents)} ${isRefund ? 'paid back' : 'received'} on ${formatDate(entry.entryDate)} by ${PAYMENT_METHODS[entry.method].toLowerCase()}${cheque} stays in the records, marked Reversed. What the customer owes goes ${isRefund ? 'down' : 'up'} by ${money(entry.amountCents)}.`)],
    fields: { reason: reasonField({ hint: 'For example: cheque returned, or wrong amount typed.' }) },
    submit: async ({ reason }, requestId) => {
      const result = await api.payments.reverse({ requestId, paymentId: entry.id, reason });
      toast(`${entry.ref} reversed. ${balanceSentence(result.outstandingCents)}.`);
      return result;
    },
  });
}
