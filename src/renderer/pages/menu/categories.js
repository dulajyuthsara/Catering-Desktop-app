/**
 * "Manage categories" for the food menu (SCREENS 15): a dialog with the list, and add, rename, archive, delete.
 * A category in use is archived, never deleted, so old bookings keep their food names (F-05).
 * Add and Rename reuse openFormDialog, so the request id and the unsaved-input guard come for free.
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { textField } from '../../components/fields.js';
import { namePair } from '../../components/name-pair.js';
import { emptyState } from '../../components/states.js';
import { statusPill } from '../../components/status.js';
import { toast } from '../../components/toast.js';
import { api, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, displayName } from '../../lib/format.js';
import { openFormDialog } from '../payments/dialogs.js';

function openNameDialog({ category = null, onSaved }) {
  const fields = {
    nameEn: textField({ name: 'nameEn', label: 'Name in English', value: category?.nameEn ?? '', optional: true, maxLength: 160 }),
    nameSi: textField({ name: 'nameSi', label: 'Name in Sinhala', value: category?.nameSi ?? '', optional: true, lang: 'si', maxLength: 160 }),
  };
  return openFormDialog({
    title: category ? 'Rename category' : 'Add category', size: 'sm', fields, saveLabel: 'Save category', onSaved,
    validate: (values) => (values.nameEn.trim() === '' && values.nameSi.trim() === '' ? { nameEn: 'Category name is missing. Enter it in English, Sinhala, or both.' } : {}),
    submit: async (values, requestId) => {
      const result = category
        ? await api.menuCategories.update({ id: category.id, version: category.version, ...values, description: category.description ?? '' })
        : await api.menuCategories.create({ requestId, ...values, description: '' });
      toast(`Category ${displayName(values)} saved.`);
      return result;
    },
  });
}

/** @param {{onChanged: () => void}} options  called after anything changed, so the menu list can reload */
export function openMenuCategoriesDialog({ onChanged }) {
  const list = h('div', { class: 'category-list', role: 'list', 'aria-label': 'Food categories' });
  const note = h('div');
  const archivedBox = h('input', { type: 'checkbox', id: 'menu-cat-archived', onChange: () => load() });

  async function run(work, done) {
    note.replaceChildren();
    try { await work(); toast(done); await load(); onChanged(); } catch (error) {
      note.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.` }));
    }
  }

  function row(category) {
    const name = displayName(category);
    const actions = [button({ label: 'Rename', size: 'sm', variant: 'quiet', onClick: () => openNameDialog({ category, onSaved: () => { load(); onChanged(); } }) })];
    if (category.archivedAt) {
      actions.push(button({ label: 'Restore', size: 'sm', variant: 'quiet', onClick: () => run(() => api.menuCategories.setArchived({ id: category.id, archived: false }), `${name} restored.`) }));
    } else {
      actions.push(button({
        label: 'Archive', size: 'sm', variant: 'quiet',
        // The main process refuses an archive while active food uses it. Say why before the click, not after.
        disabledReason: category.activeCount > 0 ? `${count(category.activeCount)} food items use it` : undefined,
        onClick: () => run(() => api.menuCategories.setArchived({ id: category.id, archived: true }), `${name} archived.`),
      }));
    }
    if (category.usedCount === 0) actions.push(button({ label: 'Delete', size: 'sm', variant: 'quiet', onClick: () => run(() => api.menuCategories.remove({ id: category.id }), `${name} deleted.`) }));
    return h('div', { class: 'category-row', role: 'listitem' },
      h('div', { class: 'category-row__name' }, namePair(category, { strong: true })),
      h('span', { class: 'category-row__count' }, `${count(category.activeCount)} food items`),
      category.archivedAt ? statusPill('Archived', 'neutral') : statusPill('Active', 'success'),
      h('div', { class: 'category-row__actions' }, actions));
  }

  async function load() {
    try {
      const rows = await api.menuCategories.list({ includeArchived: archivedBox.checked });
      list.replaceChildren(...(rows.length === 0
        ? [emptyState({ icon: 'tags', title: 'No categories yet', text: 'Categories group your food, such as Rice, Curries or Desserts.' })]
        : rows.map(row)));
    } catch (error) {
      list.replaceChildren(banner({ tone: 'danger', title: 'Could not load the categories.', text: `${messageOf(error)} Your data is safe.`, action: { label: 'Try again', onClick: load } }));
    }
  }

  const add = button({ label: 'Add category', icon: 'plus', variant: 'primary', onClick: () => openNameDialog({ onSaved: () => { load(); onChanged(); } }) });
  const dialog = openDialog({
    title: 'Food categories', size: 'md',
    body: [note, h('div', { class: 'category-tools' }, add, h('label', { class: 'check' }, archivedBox, h('span', { class: 'check__text' }, 'Show archived'))), list],
    footer: [button({ label: 'Close', variant: 'primary', onClick: () => dialog.close() })],
  });
  load();
  return dialog;
}
