/**
 * Add item / Edit item, in a dialog. This is the reference for a form in a dialog:
 * fields named like the payload keys, local checks for quick feedback, the main process for correctness,
 * a refused save keeps every entry, and the request id is created by the form.
 */
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { moneyField, quantityField, selectField, textareaField, textField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { createForm } from '../../lib/form.js';
import { categoryOptions, itemTitle } from './shared.js';

/**
 * @param {{item?: object, onSaved: (result: {id: number}) => void}} options  item present means Edit
 */
export async function openItemDialog({ item = null, onSaved }) {
  const editing = item !== null;
  const [options, code] = await Promise.all([categoryOptions(item?.categoryId ?? null), editing ? item.code : api.items.suggestCode()]);

  const fields = {
    code: textField({ name: 'code', label: 'Item code', value: code, required: 'Item code is missing. Enter a short code such as ITM-001.', maxLength: 40 }),
    categoryId: selectField({
      name: 'categoryId', label: 'Category', options, value: item?.categoryId ?? '', placeholder: 'Choose a category',
      required: options.length === 0 ? 'There is no category yet. Add one under Item categories first.' : 'Category is missing. Choose where this item belongs.',
    }),
    nameEn: textField({ name: 'nameEn', label: 'English name', value: item?.nameEn ?? '', maxLength: 160, optional: true }),
    nameSi: textField({ name: 'nameSi', label: 'Sinhala name', value: item?.nameSi ?? '', lang: 'si', maxLength: 160, optional: true }),
    description: textareaField({ name: 'description', label: 'Description', value: item?.description ?? '', optional: true, rows: 2, maxLength: 2000 }),
    ...(editing ? {} : {
      openingQuantity: quantityField({ name: 'openingQuantity', label: 'Quantity owned now', value: 0, unit: 'units', hint: 'Recorded as opening stock.', required: 'Quantity is missing. Enter 0 if you own none yet.' }),
    }),
    rentalPriceCents: moneyField({
      name: 'rentalPriceCents', label: 'Rental price per event', value: item?.rentalPriceCents ?? null,
      hint: 'Charged once per event, whatever the number of days.', required: 'Rental price is missing. Enter the price for one event.',
    }),
    replacementPriceCents: moneyField({
      name: 'replacementPriceCents', label: 'Replacement price', value: item?.replacementPriceCents ?? null, optional: true, allowZero: false,
      hint: 'Charged when an item is lost or damaged. It is not the rental price.',
    }),
    lowStockThreshold: quantityField({
      name: 'lowStockThreshold', label: 'Low-stock warning', value: item?.lowStockThreshold ?? null, optional: true, unit: 'units',
      hint: 'Warn when fewer than this are available today. Leave empty for no warning.',
    }),
  };

  const form = createForm({
    fields, title: 'Item', summary: true,
    validate: (values) => (values.nameEn.trim() === '' && values.nameSi.trim() === '' ? { nameEn: 'Enter an English name, a Sinhala name, or both.' } : {}),
    onReload: () => { dialog.close(); api.items.get({ id: item.id }).then((fresh) => openItemDialog({ item: fresh, onSaved })); },
    submit: (values, requestId) => {
      const details = {
        code: values.code, nameEn: values.nameEn, nameSi: values.nameSi, categoryId: Number(values.categoryId), description: values.description,
        rentalPriceCents: values.rentalPriceCents, replacementPriceCents: values.replacementPriceCents, lowStockThreshold: values.lowStockThreshold,
      };
      return editing
        ? api.items.update({ id: item.id, version: item.version, ...details })
        : api.items.create({ requestId, ...details, openingQuantity: values.openingQuantity ?? 0 });
    },
    onSaved: (result) => {
      toast(`${itemTitle({ ...item, nameEn: fields.nameEn.get() || '', nameSi: fields.nameSi.get(), code: fields.code.get() })} saved.`);
      form.unwatch();
      dialog.close(result);
      onSaved?.(result);
    },
  });

  const save = button({ label: 'Save item', variant: 'primary', type: 'submit' });
  form.setButton(save);
  const close = button({ label: 'Close', onClick: () => dialog.requestClose() });
  const dialog = openDialog({
    title: editing ? 'Edit item' : 'Add item', size: 'md',
    onSubmit: () => form.submit(),
    dirty: () => form.isDirty(),
    body: [
      form.slot,
      h('p', { class: 'form-note' }, 'All fields are required unless marked optional. Give an English name, a Sinhala name, or both.'),
      h('div', { class: 'form-grid' },
        h('div', null, fields.code.el), h('div', null, fields.categoryId.el),
        h('div', null, fields.nameEn.el), h('div', null, fields.nameSi.el),
        h('div', { class: 'full' }, fields.description.el),
        fields.openingQuantity ? h('div', null, fields.openingQuantity.el) : null,
        h('div', null, fields.rentalPriceCents.el),
        h('div', null, fields.replacementPriceCents.el), h('div', null, fields.lowStockThreshold.el)),
    ],
    footer: [close, save],
  });
  form.bindKeys(dialog.element);
  form.watch();
  dialog.closed.then(() => form.unwatch());
  return dialog;
}
