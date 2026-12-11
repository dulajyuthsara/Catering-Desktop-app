/** Item categories: a small list with an Add / Rename dialog. The same pattern serves food categories. */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { checkField, textField } from '../../components/fields.js';
import { namePair } from '../../components/name-pair.js';
import { emptyState, errorState } from '../../components/states.js';
import { statusPill } from '../../components/status.js';
import { dataTable } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, displayName } from '../../lib/format.js';
import { createForm } from '../../lib/form.js';

function openCategoryDialog({ category = null, onSaved }) {
  const fields = {
    nameEn: textField({ name: 'nameEn', label: 'Name in English', value: category?.nameEn ?? '', optional: true, maxLength: 160 }),
    nameSi: textField({ name: 'nameSi', label: 'Name in Sinhala', value: category?.nameSi ?? '', optional: true, lang: 'si', maxLength: 160 }),
  };
  const form = createForm({
    fields, title: 'Category',
    validate: (values) => (values.nameEn.trim() === '' && values.nameSi.trim() === '' ? { nameEn: 'Category name is missing. Enter it in English, Sinhala, or both.' } : {}),
    submit: (values, requestId) => (category
      ? api.itemCategories.update({ id: category.id, version: category.version, ...values, description: category.description })
      : api.itemCategories.create({ requestId, ...values, description: '' })),
    onSaved: (result) => {
      toast(`Category ${displayName({ nameEn: fields.nameEn.get(), nameSi: fields.nameSi.get() })} saved.`);
      dialog.close(result);
      onSaved?.(result);
    },
  });
  const save = button({ label: 'Save category', variant: 'primary', type: 'submit' });
  form.setButton(save);
  const dialog = openDialog({
    title: category ? 'Rename category' : 'Add category', size: 'sm', onSubmit: () => form.submit(), dirty: () => form.isDirty(),
    body: [form.slot, fields.nameEn.el, fields.nameSi.el], footer: [button({ label: 'Close', onClick: () => dialog.requestClose() }), save],
  });
  form.bindKeys(dialog.element);
  form.watch();
  dialog.closed.then(() => form.unwatch());
}

export async function mountCategories(ctx) {
  const state = Object.assign(ctx.state, { archived: false, ...ctx.state });
  const add = button({ label: 'Add category', icon: 'plus', variant: 'primary', title: 'Add category (Ctrl+N)', onClick: () => openCategoryDialog({ onSaved: load }) });
  ctx.setHeader({ title: 'Item categories', actions: [add] });
  const archived = checkField({ name: 'archived', label: 'Show archived', checked: state.archived });
  archived.onChange(() => { state.archived = archived.get(); load(); });
  const note = h('div');

  const run = async (work, success) => {
    note.replaceChildren();
    try { await work(); if (success) toast(success); await load(); } catch (error) { note.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.`, dismissible: true })); }
  };

  const table = dataTable({
    label: 'Item categories', density: 'two-line',
    rowMenuLabel: (row) => `Actions for ${displayName(row)}`,
    rowMenu: (row) => [
      { label: 'Rename', icon: 'pencil', onSelect: () => openCategoryDialog({ category: row, onSaved: load }) },
      row.archivedAt
        ? { label: 'Restore', icon: 'archive-restore', onSelect: () => run(() => api.itemCategories.setArchived({ id: row.id, archived: false }), `${displayName(row)} restored.`) }
        : (row.activeCount > 0
          ? { label: 'Archive', icon: 'archive', disabled: true, reason: `${count(row.activeCount)} items use it` }
          : { label: 'Archive', icon: 'archive', onSelect: () => run(() => api.itemCategories.setArchived({ id: row.id, archived: true }), `${displayName(row)} archived.`) }),
      ...(row.usedCount === 0 ? [{ label: 'Delete', icon: 'trash-2', danger: true, onSelect: () => run(() => api.itemCategories.remove({ id: row.id }), `${displayName(row)} deleted.`) }] : []),
    ],
    columns: [
      { key: 'name', label: 'Category', cell: (row) => namePair(row, { strong: true }) },
      { key: 'items', label: 'Items', num: true, width: '100px', cell: (row) => count(row.activeCount) },
      { key: 'status', label: 'Status', width: '120px', cell: (row) => (row.archivedAt ? statusPill('Archived', 'neutral') : statusPill('Active', 'success')) },
    ],
  });
  ctx.main.replaceChildren(h('div', { class: 'list-page' }, h('div', { class: 'filter-bar' }, archived.el), note, table.el));

  async function load() {
    table.setLoading();
    try {
      const rows = await api.itemCategories.list({ includeArchived: state.archived });
      if (!ctx.isCurrent()) return;
      if (rows.length === 0) table.setEmpty(emptyState({ icon: 'tags', title: 'No categories yet', text: 'Categories group your rental items, such as Plates or Cups.', action: { label: 'Add category', icon: 'plus', onClick: () => openCategoryDialog({ onSaved: load }) } }));
      else table.setRows(rows);
    } catch (error) {
      table.setError(errorState({ title: 'Could not load item categories', details: detailsOf(error), onRetry: load }));
    }
  }
  ctx.shortcuts.set('new', () => openCategoryDialog({ onSaved: load }));
  await load();
}
