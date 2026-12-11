/**
 * Add menu item / Edit menu item (SCREENS 15, Q7, Q17). Prices and costs are typed here and checked by the main
 * process. The cost is an internal estimate and never an expense (PC-08, F-10): empty means "not set", not zero.
 */
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { moneyField, selectField, textareaField, textField } from '../../components/fields.js';
import { namePairText } from '../../components/name-pair.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { createForm } from '../../lib/form.js';

/** Food categories as select options. An archived category stays selectable only for the item that already has it. */
async function categoryOptions(keepId) {
  const rows = await api.menuCategories.list({ includeArchived: keepId !== null });
  return rows.filter((row) => !row.archivedAt || row.id === keepId)
    .map((row) => ({ value: row.id, label: namePairText(row) + (row.archivedAt ? ' (archived)' : '') }));
}

/** @param {{item?: object, onSaved: (result: {id: number}) => void}} options  item present means Edit */
export async function openMenuItemDialog({ item = null, onSaved }) {
  const editing = item !== null;
  const [options, code] = await Promise.all([categoryOptions(item?.categoryId ?? null), editing ? item.code : api.menuItems.suggestCode()]);

  const fields = {
    code: textField({ name: 'code', label: 'Code', value: code, required: 'Code is missing. Enter a short code such as FD-001.', maxLength: 40 }),
    categoryId: selectField({
      name: 'categoryId', label: 'Category', options, value: item?.categoryId ?? '', placeholder: 'Choose a category',
      required: options.length === 0 ? 'There is no category yet. Use Manage categories to add one.' : 'Category is missing. Choose where this food belongs.',
    }),
    nameEn: textField({ name: 'nameEn', label: 'English name', value: item?.nameEn ?? '', maxLength: 160, optional: true }),
    nameSi: textField({ name: 'nameSi', label: 'Sinhala name', value: item?.nameSi ?? '', lang: 'si', maxLength: 160, optional: true }),
    description: textareaField({ name: 'description', label: 'Description', value: item?.description ?? '', optional: true, rows: 2, maxLength: 2000 }),
    servingUnit: textField({
      name: 'servingUnit', label: 'Serving', value: item?.servingUnit ?? '1 portion', maxLength: 40,
      required: 'Serving is missing. Say what one serving is, such as 1 portion.', hint: 'What one serving means, such as 1 portion or 1 cup.',
    }),
    sellingPriceCents: moneyField({
      name: 'sellingPriceCents', label: 'Selling price per serving', value: item?.sellingPriceCents ?? null,
      required: 'Selling price is missing. Enter the price of one serving.',
    }),
    costCents: moneyField({
      name: 'costCents', label: 'Cost per serving', value: item?.costCents ?? null, optional: true,
      hint: 'Used only for estimates. Not an expense. Leave empty if you do not know it yet.',
    }),
    notes: textareaField({ name: 'notes', label: 'Internal notes', value: item?.notes ?? '', optional: true, rows: 2, maxLength: 2000, hint: 'For the office only. Never printed.' }),
  };

  const form = createForm({
    fields, title: 'Menu item', summary: true,
    validate: (values) => (values.nameEn.trim() === '' && values.nameSi.trim() === '' ? { nameEn: 'Enter an English name, a Sinhala name, or both.' } : {}),
    onReload: () => { dialog.close(); api.menuItems.get({ id: item.id }).then((fresh) => openMenuItemDialog({ item: fresh, onSaved })); },
    submit: (values, requestId) => {
      const details = { ...values, categoryId: Number(values.categoryId) };
      return editing ? api.menuItems.update({ id: item.id, version: item.version, ...details }) : api.menuItems.create({ requestId, ...details });
    },
    onSaved: (result) => {
      toast(`${fields.nameEn.get() || fields.nameSi.get()} saved.`);
      form.unwatch();
      dialog.close(result);
      onSaved?.(result);
    },
  });

  // F-05: a booking keeps the price it was made with, so staff need not worry when editing a price.
  const priceNote = h('p', { class: 'form-note' }, 'Bookings already made keep the price they were made with. A new price applies to new bookings.');
  const save = button({ label: 'Save menu item', variant: 'primary', type: 'submit' });
  form.setButton(save);
  const dialog = openDialog({
    title: editing ? 'Edit menu item' : 'Add menu item', size: 'md', onSubmit: () => form.submit(), dirty: () => form.isDirty(),
    body: [
      form.slot,
      h('p', { class: 'form-note' }, 'Give an English name, a Sinhala name, or both.'),
      h('div', { class: 'form-grid' },
        fields.code.el, fields.categoryId.el, fields.nameEn.el, fields.nameSi.el,
        h('div', { class: 'full' }, fields.description.el),
        fields.servingUnit.el, h('div', null, fields.sellingPriceCents.el, editing ? priceNote : null),
        h('div', null, fields.costCents.el), h('div', { class: 'full' }, fields.notes.el)),
    ],
    footer: [button({ label: 'Close', onClick: () => dialog.requestClose() }), save],
  });
  form.bindKeys(dialog.element);
  form.watch();
  dialog.closed.then(() => form.unwatch());
  return dialog;
}
