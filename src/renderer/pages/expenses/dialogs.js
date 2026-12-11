/**
 * Record, correct and reverse an expense (SCREENS 19, Q20, Q24, F-06). Expenses are general business costs: there is
 * no booking field. A posted expense is never edited or deleted: a correction reverses it and records a new one.
 */
import { PAYMENT_METHODS } from '/shared/constants.js';
import { dateField, moneyField, segmentedField, selectField, textareaField, textField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { formatDate, money } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { openFormDialog, reasonField } from '../payments/dialogs.js';

const NEW_CATEGORY = '__new';

/** A small dialog for one category name. Used by "Add new category..." and by the category manager. */
export function openCategoryNameDialog({ category = null, onSaved }) {
  const fields = { name: textField({ name: 'name', label: 'Category name', value: category?.name ?? '', required: 'Category name is missing. For example: Gas or Packaging.', maxLength: 80 }) };
  return openFormDialog({
    title: category ? 'Rename category' : 'Add expense category', size: 'sm', fields, saveLabel: 'Save category', onSaved,
    submit: async (values, requestId) => {
      const result = category
        ? await api.expenseCategories.update({ id: category.id, version: category.version, name: values.name })
        : await api.expenseCategories.create({ requestId, name: values.name });
      toast(`Category ${values.name} saved.`);
      return result;
    },
  });
}

/** The select with every category, and "Add new category..." as the last choice. */
async function categoryField(keepId) {
  const load = async () => (await api.expenseCategories.list({ includeArchived: keepId !== null }))
    .filter((row) => !row.archivedAt || row.id === keepId)
    .map((row) => ({ value: row.id, label: row.name + (row.archivedAt ? ' (archived)' : '') }));
  const withNew = (list) => [...list, { value: NEW_CATEGORY, label: 'Add new category...' }];
  const field = selectField({
    name: 'categoryId', label: 'Category', options: withNew(await load()), value: keepId ?? '', placeholder: 'Choose a category',
    required: 'Category is missing. Choose what the money was spent on.',
  });
  let last = String(keepId ?? '');
  field.onChange(() => {
    if (field.get() !== NEW_CATEGORY) { last = field.get(); return; }
    field.set(last);
    openCategoryNameDialog({
      onSaved: async ({ id }) => { field.setOptions(withNew(await load()), id); last = String(id); field.focus(); },
    });
  });
  return field;
}

const methodField = (value = '') => segmentedField({
  name: 'method', label: 'Paid by', value, required: 'Paid by is missing. Choose cash, bank transfer or cheque.',
  options: Object.entries(PAYMENT_METHODS).map(([key, label]) => ({ value: key, label })),
});

const notFuture = (values) => (values.entryDate > session.today ? { entryDate: 'Date cannot be in the future.' } : {});

function detailFields(expense, category) {
  return {
    entryDate: dateField({ name: 'entryDate', label: 'Date paid', value: expense?.entryDate ?? session.today, required: 'Date is missing. Choose the day it was paid.' }),
    categoryId: category,
    description: textField({ name: 'description', label: 'Description', value: expense?.description ?? '', required: 'Description is missing. Say what was paid for.', maxLength: 160 }),
    amountCents: moneyField({ name: 'amountCents', label: 'Amount', value: expense?.amountCents ?? null, allowZero: false, required: 'Amount is missing. Enter the amount paid.' }),
    method: methodField(expense?.method ?? ''),
    reference: textField({ name: 'reference', label: 'Reference', value: expense?.reference ?? '', optional: true, maxLength: 120, hint: 'Receipt, bill or cheque number.' }),
    notes: textareaField({ name: 'notes', label: 'Notes', value: expense?.notes ?? '', optional: true, rows: 2, maxLength: 2000 }),
  };
}

const layout = (fields, tail = null) => h('div', { class: 'form-grid' },
  fields.entryDate.el, fields.categoryId.el, h('div', { class: 'full' }, fields.description.el), fields.amountCents.el,
  h('div', null, fields.method.el), fields.reference.el, h('div', { class: 'full' }, fields.notes.el), tail);

export async function openRecordDialog({ onSaved } = {}) {
  const fields = detailFields(null, await categoryField(null));
  return openFormDialog({
    title: 'Record expense', fields, saveLabel: 'Record expense', onSaved, layout: layout(fields), validate: notFuture,
    submit: async (values, requestId) => {
      const result = await api.expenses.record({ requestId, ...values, categoryId: Number(values.categoryId) });
      toast(`Expense of ${money(values.amountCents)} recorded.`);
      return result;
    },
  });
}

/** F-06: the old entry stays, marked Reversed, and a new entry carries the corrected details. */
export async function openCorrectDialog({ expense, onSaved }) {
  const fields = { ...detailFields(expense, await categoryField(expense.categoryId)), reason: reasonField({ hint: 'For example: wrong amount typed. Saved in the activity log with your name.' }) };
  // A finished month never changes, so a correction of an earlier month is dated today (the main process checks it too).
  const earlier = expense.entryDate.slice(0, 7) < session.today.slice(0, 7);
  if (earlier) fields.entryDate.reset(session.today);
  const intro = [
    h('p', { class: 'form-note' }, `The original expense ${expense.ref} stays in the records, marked Reversed. A new entry with the corrected details is added.`),
    earlier ? h('p', { class: 'form-note' }, `${expense.ref} is from ${formatDate(expense.entryDate)}. The correction is dated today, so that month stays as it was reported.`) : null,
  ];
  return openFormDialog({
    title: 'Correct expense', fields, saveLabel: 'Save correction', onSaved, intro, validate: notFuture,
    layout: layout(fields, h('div', { class: 'full' }, fields.reason.el)),
    submit: async (values, requestId) => {
      const result = await api.expenses.correct({ requestId, expenseId: expense.id, ...values, categoryId: Number(values.categoryId) });
      toast(`${expense.ref} corrected. The new entry is ${result.ref}.`);
      return result;
    },
  });
}

export function openReverseDialog({ expense, onSaved }) {
  return openFormDialog({
    title: 'Reverse this expense?', size: 'sm', danger: true, saveLabel: 'Reverse expense', cancelLabel: 'Not yet', onSaved,
    intro: [h('p', { class: 'dialog__text' }, `${expense.ref}, ${money(expense.amountCents)} for ${expense.description}, stays in the records, marked Reversed. It no longer counts as money spent.`)],
    fields: { reason: reasonField({ hint: 'For example: recorded twice. Saved in the activity log with your name.' }) },
    submit: async ({ reason }, requestId) => {
      const result = await api.expenses.reverse({ requestId, expenseId: expense.id, reason });
      toast(`${expense.ref} reversed.`);
      return result;
    },
  });
}
