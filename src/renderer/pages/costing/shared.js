/**
 * Shared by the three costing views. Every figure on these pages is an internal estimate (F-10): it is labelled so,
 * and it is never an expense and never printed for customers. The main process calculates; nothing is added up here.
 */
import { tabs } from '../../components/tabs.js';
import { h } from '../../lib/dom.js';

export const ESTIMATE_NOTE = 'Estimated figures. Not actual expenses.';
export const note = () => h('p', { class: 'costing-note' }, ESTIMATE_NOTE);

const ADDRESS = { margins: '/costing', plate: '/costing/new', saved: '/costing?tab=saved' };

/** The strip at the top of every costing view. Choosing another tab opens its address (asks first if work is unsaved). */
export function costingTabs(ctx, active) {
  const strip = tabs({
    label: 'Menu costing', active,
    items: [{ id: 'margins', label: 'Item margins' }, { id: 'plate', label: 'Plate calculator' }, { id: 'saved', label: 'Saved plates' }],
    onChange: (id) => { if (id !== active) ctx.navigate(ADDRESS[id]); },
  });
  return strip;
}

/** "12.5%" or a dash when there is nothing to compare (no cost set, or a price of zero). */
export const percent = (value) => (value === null || value === undefined ? '-' : `${value}%`);
