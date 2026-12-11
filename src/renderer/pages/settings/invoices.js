/**
 * Invoice settings (SCREENS 23, Q8, F-03). Numbers only go up and are never used again, so the dialog says what
 * the main process will refuse. There is no discount switch: a discount is given on the booking, with a reason (PC-27).
 */
import { button } from '../../components/buttons.js';
import { quantityField, textField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { openFormDialog } from '../payments/dialogs.js';
import { refreshSession, sectionForm, settingRow } from './shared.js';

function openNumberingDialog({ numbering, onSaved }) {
  const fields = {
    prefix: textField({ name: 'prefix', label: 'Prefix', value: numbering.prefix, required: 'Prefix is missing. Use capital letters, such as INV-.', maxLength: 10 }),
    nextNumber: quantityField({ name: 'nextNumber', label: 'Next invoice number', value: numbering.lastValue + 1, min: 1, required: 'Next number is missing.', hint: `Invoice ${numbering.lastValue} is the last one used, so use ${numbering.lastValue + 1} or higher.` }),
  };
  return openFormDialog({
    title: 'Change invoice numbering', size: 'sm', fields, saveLabel: 'Save numbering', onSaved,
    intro: [h('p', { class: 'form-note' }, 'Numbers can only go up. This is needed after a restore on another computer, if later invoices are already with customers.')],
    submit: async (values) => { const result = await api.settings.setInvoiceNumbering(values); toast('Invoice numbering saved.'); return result; },
  });
}

export function buildInvoices(ctx, data, { reload }) {
  const { invoiceNumbering: numbering, preferences } = data;
  const fields = {
    currencySymbol: textField({ name: 'currencySymbol', label: 'Currency label', value: preferences.currencySymbol, required: 'Currency label is missing. For example: LKR.', maxLength: 6, hint: 'Shown before every amount.' }),
  };
  return sectionForm(ctx, {
    title: 'Invoice settings', fields,
    layout: h('div', { class: 'stack' },
      settingRow('Next invoice number', numbering.nextNumber, button({ label: 'Change', onClick: () => openNumberingDialog({ numbering, onSaved: reload }) })),
      h('p', { class: 'form-note' }, 'Invoice numbers are given when an invoice is issued and are never used again.'),
      fields.currencySymbol.el),
    submit: (values) => api.settings.updatePreferences(values),
    onSaved: async () => { await refreshSession(); await reload(); },
  });
}
