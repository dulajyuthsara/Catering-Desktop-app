/** "Showing 51-100 of 210", Previous / Next, page size. Hidden when everything fits one page. */
import { h } from '../lib/dom.js';
import { button } from './buttons.js';
import { count } from '../lib/format.js';

export const PAGE_SIZES = [25, 50, 100];

/**
 * @param {{page: number, pageSize: number, total: number, onPage: (page: number) => void,
 *   onPageSize: (size: number) => void}} options
 */
export function pager({ page, pageSize, total, onPage, onPageSize }) {
  if (total <= Math.min(...PAGE_SIZES)) return h('div', { class: 'pager', hidden: true });
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const last = Math.max(1, Math.ceil(total / pageSize));
  return h('nav', { class: 'pager', 'aria-label': 'Pages' },
    h('span', { class: 'pager__range', 'aria-live': 'polite' }, `Showing ${count(from)}-${count(to)} of ${count(total)}`),
    h('div', { class: 'pager__controls' },
      button({ label: 'Previous', icon: 'chevron-left', size: 'sm', onClick: () => onPage(page - 1), ...(page <= 1 ? { 'aria-disabled': 'true' } : {}) }),
      button({ label: 'Next', size: 'sm', onClick: () => onPage(page + 1), ...(page >= last ? { 'aria-disabled': 'true' } : {}) }),
      h('label', { class: 'pager__size' }, 'Rows per page',
        h('select', { class: 'field__select field__select--sm', onChange: (event) => onPageSize(Number(event.target.value)) },
          PAGE_SIZES.map((size) => h('option', { value: size, selected: size === pageSize }, String(size)))))));
}
