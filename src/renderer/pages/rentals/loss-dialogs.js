/**
 * Dialogs of Missing & damaged (SCREENS 12). Each one sends one request and shows what the main process refused, beside the field.
 * A unit is charged once, at the full replacement price (F-11, I-11). The main process works out every amount, and staff see it before they confirm (PC-22).
 */
import { banner } from '../../components/banner.js';
import { dateField, quantityField, textareaField } from '../../components/fields.js';
import { namePairText } from '../../components/name-pair.js';
import { toast } from '../../components/toast.js';
import { api, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, money, pluralize } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { openFormDialog, reasonField } from '../payments/dialogs.js';

const subject = (loss) => h('p', { class: 'dialog-subject' }, h('strong', null, loss.bookingRef), ` ${loss.customerName}. ${namePairText(loss)}`);
const stillText = (loss) => `${pluralize(loss.openQty, 'unit')} of ${count(loss.quantity)} still ${loss.type === 'missing' ? 'missing' : loss.type === 'damaged' ? 'damaged' : 'lost'}.`;
const futureDate = (values) => (values.tripDate > session.today ? { tripDate: 'This date is in the future. Choose today or an earlier day.' } : {});

/** A quantity that may not pass what is left. The main process checks it again. */
const unitsField = (name, label, loss, { value = loss.openQty, min = 1 } = {}) => quantityField({
  name, label, value, min, max: loss.openQty, required: 'Enter a number. Use 0 for none.', maxMessage: `Only ${count(loss.openQty)} are left. Use ${count(loss.openQty)} or fewer.`,
});

/**
 * "Charge: 6 x LKR 200.00 = LKR 1,200.00", worked out by the main process, or the reason there is no amount.
 * `show(units)` follows the quantity on the form; `show(null)` asks for everything that can still be charged.
 */
function amountLine(loss, label) {
  const el = h('p', { class: 'charge-line', 'aria-live': 'polite' });
  let latest = 0;
  /** Replaces the line with words, and makes any answer still on its way stale. */
  function say(text) {
    latest += 1;
    el.textContent = text;
  }
  async function show(units) {
    const mine = (latest += 1);
    if (loss.replacementPriceCents === null) { el.textContent = 'The replacement price is not set. Set it in the item first.'; return; }
    if (units !== null && (units < 1 || units > loss.openQty)) { el.textContent = `Replacement price ${money(loss.replacementPriceCents)} each.`; return; }
    try {
      const quote = await api.rentals.chargeQuote({ lossId: loss.id, quantity: units });
      if (mine !== latest) return;
      // Part of the charge may already have been taken back, so the credit is what is left.
      if (quote.limited) el.replaceChildren(`${label}: `, h('strong', null, money(quote.amountCents)), ', which is what is still charged.');
      else el.replaceChildren(`${label}: ${count(quote.quantity)} x ${money(quote.unitCents)} = `, h('strong', null, money(quote.amountCents)));
    } catch (error) {
      if (mine === latest) el.textContent = `Could not work out the amount. ${messageOf(error)}`;
    }
  }
  return { el, show, say };
}

/** Missing units that the customer brings back later. */
export function openMarkReturnedDialog({ loss, onSaved }) {
  const fields = {
    goodQty: unitsField('goodQty', 'Back in good condition', loss, { min: 0 }),
    damagedQty: unitsField('damagedQty', 'Back damaged', loss, { value: 0, min: 0 }),
    tripDate: dateField({ name: 'tripDate', label: 'Date returned', value: session.today, required: 'Date is missing. Choose the day they came back.' }),
    notes: textareaField({ name: 'notes', label: 'Notes', optional: true, rows: 2, maxLength: 400 }),
  };
  return openFormDialog({
    title: 'Mark as returned', saveLabel: 'Mark returned', onSaved, fields,
    intro: [subject(loss), h('p', { class: 'form-note' }, `${stillText(loss)} Returned units go back into stock.`)],
    layout: h('div', { class: 'form-grid' }, fields.goodQty.el, fields.damagedQty.el, fields.tripDate.el, h('div', { class: 'full' }, fields.notes.el)),
    validate: (values) => ({
      ...futureDate(values),
      ...(values.goodQty + values.damagedQty === 0 ? { goodQty: 'Enter 1 or more in total.' } : {}),
      ...(values.goodQty + values.damagedQty > loss.openQty ? { goodQty: `Only ${count(loss.openQty)} are still missing. Use ${count(loss.openQty)} or fewer in total.` } : {}),
    }),
    submit: async (values, requestId) => {
      const result = await api.rentals.returnMissing({ requestId, lossId: loss.id, ...values });
      toast(`${pluralize(values.goodQty + values.damagedQty, 'unit')} back for ${loss.bookingRef}.${values.damagedQty > 0 ? ' The damaged ones are listed under To decide.' : ''}`);
      return result;
    },
  });
}

const LOST_TEXT = {
  charge: (loss, quantity) => `The stock count goes down by ${count(quantity)} and the amount below is added to the customer's balance.`,
  waive: (loss, quantity) => `The stock count goes down by ${count(quantity)}. The customer is not charged.`,
  later: (loss, quantity) => `The stock count goes down by ${count(quantity)}. The customer is not charged yet: you can charge it later under To decide.`,
};

/** I-10, I-11: only staff turn a missing unit into a lost one. Nothing does it by date. */
export function openConfirmLostDialog({ loss, decision, onSaved }) {
  const quantity = unitsField('quantity', 'Units lost', loss);
  const reason = reasonField({ required: 'Reason is missing. Say what happened, in a few words.' });
  const text = h('p', { class: 'form-note', 'aria-live': 'polite' });
  const amount = decision === 'charge' ? amountLine(loss, 'Charge') : null;
  const paint = () => {
    const units = quantity.get() ?? 0;
    text.textContent = LOST_TEXT[decision](loss, units);
    amount?.show(units);
  };
  quantity.onChange(paint);
  const labels = { charge: 'Confirm lost and charge', waive: 'Confirm lost without charge', later: 'Confirm lost' };
  const opened = openFormDialog({
    title: labels[decision], saveLabel: labels[decision], cancelLabel: 'Not yet', danger: decision === 'charge', onSaved,
    fields: { quantity, reason },
    intro: [subject(loss), h('p', { class: 'form-note' }, stillText(loss))],
    layout: h('div', { class: 'stack' }, quantity.el, text, amount?.el ?? null, reason.el),
    submit: async (values, requestId) => {
      const result = await api.rentals.confirmLost({
        requestId, bookingId: loss.bookingId, lineId: loss.bookingItemId, missingId: loss.id, quantity: values.quantity, decision, reason: values.reason,
      });
      toast(decision === 'charge' ? `${pluralize(values.quantity, 'unit')} confirmed lost and charged to ${loss.bookingRef}.` : `${pluralize(values.quantity, 'unit')} confirmed lost for ${loss.bookingRef}. No charge was added.`);
      return result;
    },
  });
  paint();
  return opened;
}

/** PC-22: the charge is proposed at full replacement price and staff confirm it. */
export function openChargeDialog({ loss, onSaved }) {
  const amount = amountLine(loss, 'Charge');
  amount.show(null);
  return openFormDialog({
    title: 'Confirm charge', saveLabel: 'Confirm charge', cancelLabel: 'Not yet', danger: true, onSaved, fields: {},
    intro: [
      subject(loss), amount.el,
      h('p', { class: 'dialog__text' }, 'This amount is added to what the customer owes. It is charged once. The units stay as they are.'),
    ],
    submit: async (_values, requestId) => {
      const result = await api.rentals.chargeLoss({ requestId, lossId: loss.id });
      toast(`Charge added to ${loss.bookingRef}.`);
      return result;
    },
  });
}

export function openWaiveDialog({ loss, onSaved }) {
  return openFormDialog({
    title: 'Do not charge for this?', saveLabel: 'Do not charge', cancelLabel: 'Not yet', onSaved,
    intro: [subject(loss), h('p', { class: 'dialog__text' }, 'The record stays, marked as not charged. The customer owes nothing for it.')],
    fields: { reason: reasonField({ required: 'Reason is missing. Say why it is not charged.' }) },
    submit: async ({ reason }) => {
      const result = await api.rentals.waiveLoss({ lossId: loss.id, reason });
      toast(`No charge for ${loss.ref}.`);
      return result;
    },
  });
}

/** I-09: damaged units go back to the shelf or leave the business, and only on purpose. */
export function openResolveDamageDialog({ loss, action, onSaved }) {
  const isRepair = action === 'repair';
  const quantity = unitsField('quantity', isRepair ? 'Units repaired' : 'Units to throw away', loss);
  const reason = reasonField({ hint: isRepair ? 'For example: handle mended. Saved in the activity log with your name.' : 'For example: cannot be repaired. Saved in the activity log with your name.' });
  return openFormDialog({
    title: isRepair ? 'Mark as repaired' : 'Write off damaged units', saveLabel: isRepair ? 'Mark repaired' : 'Write off', cancelLabel: 'Not yet', danger: !isRepair, onSaved,
    intro: [subject(loss), h('p', { class: 'dialog__text' }, `${stillText(loss)} ${isRepair ? 'Repaired units go back into the store.' : 'The stock count goes down. The units are gone for good.'}`)],
    fields: { quantity, reason }, layout: h('div', { class: 'stack' }, quantity.el, reason.el),
    submit: async (values, requestId) => {
      const result = await api.rentals.resolveDamage({ requestId, lossId: loss.id, action, ...values });
      toast(isRepair ? `${pluralize(values.quantity, 'unit')} back in the store.` : `${pluralize(values.quantity, 'unit')} written off.`);
      return result;
    },
  });
}

/**
 * I-11: the charge stays in the records and a credit is added for units found in good condition.
 * Units found broken stay charged, because damage is charged at the full price (Q14, PC-22). Refunds are a separate step.
 */
export function openFoundDialog({ loss, onSaved }) {
  const fields = {
    goodQty: unitsField('goodQty', 'Found in good condition', loss, { min: 0 }),
    damagedQty: unitsField('damagedQty', 'Found damaged', loss, { value: 0, min: 0 }),
    reason: reasonField({ hint: 'For example: the customer found it in the hall. Saved in the activity log with your name.', required: 'Reason is missing. Say how it was found.' }),
  };
  const credit = loss.chargeStatus === 'charged' ? amountLine(loss, 'Credit') : null;
  const paint = () => {
    const good = fields.goodQty.get() ?? 0;
    if (!credit) return;
    if (good > 0) credit.show(good);
    else credit.say('No credit: units found damaged stay charged.');
  };
  fields.goodQty.onChange(paint);
  fields.damagedQty.onChange(paint);
  const opened = openFormDialog({
    title: 'Item found', saveLabel: 'Record found', cancelLabel: 'Not yet', onSaved, fields,
    intro: [
      subject(loss), h('p', { class: 'form-note' }, stillText(loss)),
      loss.chargeStatus === 'charged'
        ? banner({ tone: 'info', text: 'The original charge stays in the records. Units found in good condition are credited. Units found damaged stay charged, because damage is charged at the full price. A refund is only recorded if you do that yourself.' })
        : h('p', { class: 'form-note' }, 'It was not charged, so no credit is needed. Units found damaged can still be charged under To decide.'),
    ],
    layout: h('div', { class: 'stack' }, h('div', { class: 'form-grid' }, fields.goodQty.el, fields.damagedQty.el), credit?.el ?? null, fields.reason.el),
    validate: (values) => ({
      ...(values.goodQty + values.damagedQty === 0 ? { goodQty: 'Enter 1 or more in total.' } : {}),
      ...(values.goodQty + values.damagedQty > loss.openQty ? { goodQty: `Only ${count(loss.openQty)} are still lost. Use ${count(loss.openQty)} or fewer in total.` } : {}),
    }),
    submit: async (values, requestId) => {
      const result = await api.rentals.recoverLoss({ requestId, lossId: loss.id, ...values });
      toast(result.creditCents > 0 ? `Found. A credit of ${money(result.creditCents)} was added to ${loss.bookingRef}.` : `Found. ${loss.bookingRef} was not changed.`);
      return result;
    },
  });
  paint();
  return opened;
}
