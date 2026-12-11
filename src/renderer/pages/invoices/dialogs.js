/**
 * Void, revise, issue and supplement. Used by the invoice list, the invoice page and the preview. They call
 * api.invoices.void / revise / issue / supplement with an invoice record ({id, number}) or a booking id and the fingerprint
 * of the preview that staff saw. An issued invoice is never edited: it is voided or replaced, with a reason (F-03, F-04).
 * An invoice is not a payment and never changes what was received (F-09).
 */
import { confirmDialog } from '../../components/dialog.js';
import { toast } from '../../components/toast.js';
import { api, newRequestId } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { openFormDialog, reasonField } from '../payments/dialogs.js';

/** F-04: the invoice stays in the records, marked Void, and its number is never used again. */
export function openVoidDialog({ invoice, onSaved }) {
  return openFormDialog({
    title: `Void ${invoice.number}?`, size: 'sm', danger: true, saveLabel: 'Void invoice', cancelLabel: 'Not yet', onSaved,
    intro: [h('p', { class: 'dialog__text' }, 'The invoice stays in the records marked Void. Its number is not used again. Payments are not affected.')],
    fields: { reason: reasonField({ required: 'Reason is missing. Say why the invoice is void.', hint: 'For example: wrong customer. Saved in the activity log with your name.' }) },
    submit: async ({ reason }) => {
      const result = await api.invoices.void({ invoiceId: invoice.id, reason });
      toast(`${invoice.number} is void.`);
      return result;
    },
  });
}

/** The old invoice and its additions are voided and the new one is issued together, or neither happens. */
export function openReviseDialog({ invoice, fingerprint, onSaved }) {
  return openFormDialog({
    title: `Revise ${invoice.number}?`, size: 'md', danger: true, saveLabel: 'Void and reissue', cancelLabel: 'Not yet', onSaved,
    intro: [h('p', { class: 'dialog__text' }, `${invoice.number} will be voided and a new invoice with a new number will be created from the booking as shown in the preview. Payments are not affected.`)],
    fields: { reason: reasonField({ required: 'Reason is missing. Say what was wrong.', hint: 'For example: the quantity was wrong. Saved in the activity log with your name.' }) },
    submit: async ({ reason }, requestId) => {
      const result = await api.invoices.revise({ requestId, invoiceId: invoice.id, fingerprint, reason });
      toast(`${invoice.number} voided. ${result.number} issued.`);
      return result;
    },
  });
}

/** One request per preview: asking twice about the same preview cannot issue two invoices. */
const attempts = new Map();
const requestFor = (key) => {
  if (!attempts.has(key)) attempts.set(key, newRequestId());
  return attempts.get(key);
};

/**
 * Asks, then issues. Returns the result, or null when staff said "Not yet". A refusal is thrown to the caller.
 * @param {{bookingId: number, fingerprint: string, supplementsInvoice?: {id: number, number: string}}} options
 */
export async function issueWithConfirm({ bookingId, fingerprint, supplementsInvoice = null }) {
  const isExtra = supplementsInvoice !== null;
  const yes = await confirmDialog({
    title: isExtra ? 'Issue this supplementary invoice?' : 'Issue this invoice?',
    text: isExtra
      ? `A supplementary invoice has its own number and refers to ${supplementsInvoice.number}. Once issued it cannot be edited.`
      : 'An invoice number is given now. An issued invoice cannot be edited. To change it later you can void it, or add a supplementary invoice.',
    confirmLabel: isExtra ? 'Issue supplementary invoice' : 'Issue invoice', cancelLabel: 'Not yet',
  });
  if (!yes) return null;
  const requestId = requestFor(`${bookingId}:${supplementsInvoice?.id ?? 0}:${fingerprint}`);
  const result = isExtra
    ? await api.invoices.supplement({ requestId, invoiceId: supplementsInvoice.id, fingerprint })
    : await api.invoices.issue({ requestId, bookingId, fingerprint });
  toast(`${result.number} issued.`);
  return result;
}
