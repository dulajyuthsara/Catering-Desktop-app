/**
 * Adjust stock. The main process decides what each type does and whether it is allowed.
 * This dialog shows the figures it was given, never a calculated "after" value (the screen does not do arithmetic).
 */
import { STOCK_ADJUSTMENTS } from '/shared/constants.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { quantityField, radioField, textareaField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { ApiError, api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, pluralize } from '../../lib/format.js';
import { createForm } from '../../lib/form.js';
import { itemTitle } from './shared.js';

const LIMIT = 1_000_000;

/** @param {{item: object, onSaved: (result: object) => void}} options */
export function openAdjustDialog({ item, onSaved }) {
  const fields = {
    type: radioField({
      name: 'type', label: 'What happened?', required: 'Choose what happened.',
      options: Object.entries(STOCK_ADJUSTMENTS).map(([value, { label, hint }]) => ({ value, label, hint })),
    }),
    quantity: quantityField({ name: 'quantity', label: 'Quantity', min: 1, max: LIMIT, unit: 'units', required: 'Quantity is missing. Enter how many units.', maxMessage: 'This number is too large.' }),
    reason: textareaField({ name: 'reason', label: 'Reason', rows: 2, hint: 'Saved in the activity log with your name.', maxLength: 400 }),
  };

  const form = createForm({
    fields, title: 'Adjustment',
    validate: (values) => (values.type !== 'purchase' && values.reason.trim() === '' ? { reason: 'Reason is missing. Say why, in a few words.' } : {}),
    submit: async (values, requestId) => {
      try {
        return await api.items.adjustStock({
          requestId, itemId: item.id, type: values.type, quantity: values.quantity,
          reason: values.reason.trim() || STOCK_ADJUSTMENTS[values.type].label,
        });
      } catch (error) {
        // "Only 20 are in store" belongs beside the quantity.
        if (error instanceof ApiError && error.code === 'NOT_ENOUGH_STOCK') {
          throw new ApiError({ code: 'VALIDATION', message: error.message, details: { fields: { quantity: error.message } } });
        }
        throw error;
      }
    },
    onSaved: (result) => {
      toast(`Stock saved for ${itemTitle(item)}.`);
      dialog.close(result);
      onSaved?.(result);
    },
  });

  const save = button({ label: 'Save adjustment', variant: 'primary', type: 'submit' });
  form.setButton(save);
  const dialog = openDialog({
    title: `Adjust stock: ${itemTitle(item)}`, size: 'sm', onSubmit: () => form.submit(), dirty: () => form.isDirty(),
    body: [
      form.slot,
      h('div', { class: 'adjust-now' },
        h('span', null, 'Total owned', h('strong', null, count(item.ownedQty))),
        h('span', null, 'In store', h('strong', null, count(item.onHandQty))),
        h('span', null, 'Damaged', h('strong', null, count(item.damagedQty))),
        h('span', null, 'Out with customers', h('strong', null, count(item.outQty)))),
      fields.type.el, fields.quantity.el, fields.reason.el,
      h('p', { class: 'form-note' }, `The main program checks the result. ${pluralize(item.onHandQty, 'unit')} in store now.`),
    ],
    footer: [button({ label: 'Close', onClick: () => dialog.requestClose() }), save],
  });
  form.bindKeys(dialog.element);
  form.watch();
  dialog.closed.then(() => form.unwatch());
  return dialog;
}
