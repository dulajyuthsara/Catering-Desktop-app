/**
 * Expense categories (Q23): the nine starting ones plus any staff add. A category with expenses is archived, never
 * deleted, so old expenses keep their category (F-06). Rename keeps the history under the new name.
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { statusPill } from '../../components/status.js';
import { toast } from '../../components/toast.js';
import { api, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count } from '../../lib/format.js';
import { openCategoryNameDialog } from './dialogs.js';

export function openExpenseCategories({ onChanged }) {
  const list = h('div', { class: 'category-list', role: 'list', 'aria-label': 'Expense categories' });
  const note = h('div');
  const archivedBox = h('input', { type: 'checkbox', onChange: () => load() });

  async function run(work, done) {
    note.replaceChildren();
    try { await work(); toast(done); await load(); onChanged(); } catch (error) {
      note.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.` }));
    }
  }
  const changed = () => { load(); onChanged(); };

  const row = (category) => h('div', { class: 'category-row', role: 'listitem' },
    h('strong', { class: 'truncate', title: category.name }, category.name),
    h('span', { class: 'category-row__count' }, `${count(category.usedCount)} expenses`),
    category.archivedAt ? statusPill('Archived', 'neutral') : statusPill('Active', 'success'),
    h('div', { class: 'category-row__actions' },
      button({ label: 'Rename', size: 'sm', variant: 'quiet', onClick: () => openCategoryNameDialog({ category, onSaved: changed }) }),
      category.archivedAt
        ? button({ label: 'Restore', size: 'sm', variant: 'quiet', onClick: () => run(() => api.expenseCategories.setArchived({ id: category.id, archived: false }), `${category.name} restored.`) })
        : button({ label: 'Archive', size: 'sm', variant: 'quiet', onClick: () => run(() => api.expenseCategories.setArchived({ id: category.id, archived: true }), `${category.name} archived.`) }),
      category.usedCount === 0 ? button({ label: 'Delete', size: 'sm', variant: 'quiet', onClick: () => run(() => api.expenseCategories.remove({ id: category.id }), `${category.name} deleted.`) }) : null));

  async function load() {
    try {
      const rows = await api.expenseCategories.list({ includeArchived: archivedBox.checked });
      list.replaceChildren(...rows.map(row));
    } catch (error) {
      list.replaceChildren(banner({ tone: 'danger', title: 'Could not load the categories.', text: `${messageOf(error)} Your data is safe.`, action: { label: 'Try again', onClick: load } }));
    }
  }

  const dialog = openDialog({
    title: 'Expense categories', size: 'md',
    body: [note, h('div', { class: 'category-tools' },
      button({ label: 'Add category', icon: 'plus', variant: 'primary', onClick: () => openCategoryNameDialog({ onSaved: changed }) }),
      h('label', { class: 'check' }, archivedBox, h('span', { class: 'check__text' }, 'Show archived'))), list],
    footer: [button({ label: 'Close', variant: 'primary', onClick: () => dialog.close() })],
  });
  load();
  return dialog;
}
