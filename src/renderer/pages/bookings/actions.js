/** Cancel, complete, reopen and food preparation. Each one is a dialog that says what will happen. */
import { PAYMENT_METHODS } from '/shared/constants.js';
import { banner } from '../../components/banner.js';
import { confirmDialog } from '../../components/dialog.js';
import { dateField, moneyField, radioField, selectField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { formatTimestamp, money, pluralize } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { openFormDialog, reasonField } from '../payments/dialogs.js';
import { balanceSentence } from './shared.js';

export const STAGES = [
  { value: 'pending', label: 'Not started', at: null },
  { value: 'ingredients_ordered', label: 'Ingredients ordered', at: 'ingredientsOrderedAt' },
  { value: 'cooking_started', label: 'Cooking started', at: 'cookingStartedAt' },
  { value: 'served', label: 'Served', at: 'servedAt' },
];
export const stageOf = (booking) => STAGES.find((stage) => stage.value === booking.preparationState) ?? STAGES[0];

function preparationFact(booking) {
  if (booking.preparationState === 'not_applicable') return null;
  const stage = stageOf(booking);
  if (!stage.at) return h('p', null, 'Food preparation has not started.');
  return banner({ tone: 'warning', text: `Food: ${stage.label.toLowerCase()}, recorded on ${formatTimestamp(booking[stage.at])}.` });
}

/**
 * Q21, PC-31, PC-14: nothing is owed before food preparation starts and before equipment is sent.
 * After either, staff type the agreed amount themselves. The main process decides (`cancelWithCharge`).
 * I-12: only equipment that is not sent yet is released.
 */
export function openCancelDialog({ booking, onSaved }) {
  const isDraft = booking.status === 'draft';
  const mayCharge = booking.actions.cancelWithCharge === true;
  const noChargeNote = booking.preparationState === 'not_applicable'
    ? 'No charge is possible, because no equipment was sent out.'
    : 'No charge is possible, because food preparation has not started and no equipment was sent out.';
  const received = booking.receivedCents;
  const charge = moneyField({ name: 'chargeCents', label: 'Cancellation charge', optional: true, hint: 'Enter an amount only if you agreed one with the customer. The program adds no charge by itself.' });
  const decision = radioField({
    name: 'decision', label: 'What happens to the money received?', value: 'later',
    options: [{ value: 'later', label: 'Decide later', hint: 'It stays on the booking and shows as In credit.' }, { value: 'refund', label: 'Record a refund now' }],
  });
  const refundCents = moneyField({ name: 'refundCents', label: 'Amount paid back', allowZero: false });
  const method = selectField({ name: 'method', label: 'Method', value: 'cash', options: Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label })) });
  const entryDate = dateField({ name: 'entryDate', label: 'Date paid back', value: session.today, required: 'Choose the day the money was paid back.' });
  const after = h('p', { class: 'balance-line', 'aria-live': 'polite' });
  const refundBox = h('div', { class: 'form-grid', hidden: true }, refundCents.el, method.el, entryDate.el);
  const isRefunding = () => received > 0 && decision.get() === 'refund';
  // F-08: the main process gives the balance once cancelled (charges, charge credits and money received
  // included). Only what is typed here is added: the charge, and a refund that takes money back out.
  const base = booking.outstandingIfCancelledCents;
  const balanceAfter = () => base + (mayCharge ? charge.get() ?? 0 : 0) + (isRefunding() ? refundCents.get() ?? 0 : 0);
  const paint = () => {
    refundBox.hidden = !isRefunding();
    after.replaceChildren(h('strong', null, `After cancelling: ${balanceAfter() === 0 ? 'nothing to pay' : balanceSentence(balanceAfter())}`));
  };
  for (const field of [charge, decision, refundCents]) field.onChange(paint);

  const fields = { reason: reasonField({ required: 'Reason is missing. Say why the booking is cancelled.' }), chargeCents: charge, decision, refundCents, method, entryDate };
  const opened = openFormDialog({
    title: `Cancel ${booking.ref}?`, fields, danger: true, saveLabel: 'Cancel booking', cancelLabel: 'Keep booking', onSaved,
    layout: h('div', { class: 'stack' },
      isDraft ? h('p', null, 'This draft set no stock aside. It stays in the records, marked Cancelled.')
        : h('p', null, 'Stock that is not sent out yet becomes free for other bookings. A cancelled booking cannot be opened again, but you can copy it.'),
      booking.outQty > 0 ? banner({ tone: 'warning', text: `${pluralize(booking.outQty, 'unit is', 'units are')} still with the customer. Collect them back as usual.` }) : null,
      preparationFact(booking), fields.reason.el,
      mayCharge ? charge.el : isDraft ? null : h('p', { class: 'form-note' }, noChargeNote),
      received > 0 ? h('p', null, 'Money already received: ', h('strong', null, money(received))) : null,
      received > 0 ? decision.el : null, refundBox, received > 0 || mayCharge || base !== 0 ? after : null),
    validate: (values) => {
      if (!isRefunding()) return {};
      if (!values.refundCents) return { refundCents: 'Amount is missing. Enter the amount you paid back.' };
      if (values.refundCents > received) return { refundCents: `Refund is more than the ${money(received)} received. Enter a smaller amount.` };
      return values.entryDate > session.today ? { entryDate: 'Date cannot be in the future.' } : {};
    },
    submit: async (values, requestId) => {
      const result = await api.bookings.cancel({
        requestId, id: booking.id, version: booking.version, reason: values.reason, chargeCents: mayCharge ? values.chargeCents ?? 0 : 0, notes: '',
        refund: isRefunding() ? { amountCents: values.refundCents, method: values.method, entryDate: values.entryDate, reference: '' } : null,
      });
      toast(`${booking.ref} cancelled.`);
      return result;
    },
  });
  paint();
  return opened;
}

/** Operational only: a completed booking may still be unpaid. */
export async function completeBooking(booking) {
  const ok = await confirmDialog({
    title: 'Mark this booking completed?', confirmLabel: 'Mark completed',
    text: 'Completed means the event is over and all equipment is settled. The customer can still owe money.',
  });
  if (!ok) return false;
  await api.bookings.complete({ id: booking.id, version: booking.version });
  toast(`${booking.ref} completed.`);
  return true;
}

export const openReopenDialog = ({ booking, onSaved }) => openFormDialog({
  title: `Reopen ${booking.ref}?`, size: 'sm', saveLabel: 'Reopen booking', cancelLabel: 'Not yet', onSaved,
  intro: [h('p', null, 'The booking becomes Confirmed again and can be changed.')], fields: { reason: reasonField() },
  submit: async ({ reason }) => { const result = await api.bookings.reopen({ id: booking.id, version: booking.version, reason }); toast(`${booking.ref} reopened.`); return result; },
});

/** Q21: this recorded moment decides whether a cancellation may be charged, so going back needs a reason. */
export function openPreparationDialog({ booking, onSaved }) {
  const current = STAGES.indexOf(stageOf(booking));
  const stage = radioField({ name: 'stage', label: 'How far is the food?', value: STAGES[current].value, options: STAGES.map(({ value, label, at }) => ({ value, label, hint: at && booking[at] ? `Recorded on ${formatTimestamp(booking[at])}` : undefined })) });
  const reason = reasonField({ required: null });
  const isBack = () => STAGES.findIndex((entry) => entry.value === stage.get()) < current;
  const opened = openFormDialog({
    title: 'Food preparation', size: 'sm', saveLabel: 'Save', onSaved, fields: { stage, reason },
    validate: (values) => (isBack() && values.reason.trim() === '' ? { reason: 'Reason is missing. Say why the recorded step was wrong.' } : {}),
    submit: async (values) => {
      const result = await api.bookings.setPreparation({ id: booking.id, version: booking.version, stage: values.stage, reason: isBack() ? values.reason : '' });
      toast(`${booking.ref}: food ${STAGES.find((entry) => entry.value === values.stage).label.toLowerCase()}.`);
      return result;
    },
  });
  const paint = () => { reason.el.hidden = !isBack(); };
  stage.onChange(paint);
  paint();
  return opened;
}
