/** Small helpers the items pages share. Copy the pattern, not the details. */
import { api } from '../../lib/api.js';
import { displayName } from '../../lib/format.js';

/** Categories as select options. An archived category is offered only if the item already has it. */
export async function categoryOptions(currentId = null) {
  const categories = await api.itemCategories.list({ includeArchived: true });
  return categories
    .filter((category) => !category.archivedAt || category.id === currentId)
    .map((category) => ({ value: category.id, label: displayName(category) + (category.archivedAt ? ' (archived)' : '') }));
}

/** Text for a plain-text place: titles, aria-labels, toasts. */
export const itemTitle = (item) => displayName(item) || item.code;

/** "Fewer than 10 available" or "Not set" for the low-stock warning (PC-05). */
export const lowStockText = (threshold) => (threshold === null || threshold === undefined ? null : `Warn when fewer than ${threshold.toLocaleString('en-US')} are available`);
