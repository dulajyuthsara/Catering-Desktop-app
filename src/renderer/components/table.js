/**
 * The data table: sticky header, visible sort, text left and numbers right, a real link in the
 * first cell, a row menu, totals footer, and loading / empty / no-results / error states.
 *
 *   const table = dataTable({
 *     label: 'Rental items',
 *     columns: [
 *       { key: 'code', label: 'Code', sort: 'code', width: '96px', primary: true, cell: (row) => row.code },
 *       { key: 'owned', label: 'Total owned', sort: 'owned', num: true, width: '110px', cell: (row) => count(row.ownedQty) },
 *     ],
 *     rowHref: (row) => `#/items/${row.id}`,
 *     rowMenu: (row) => [{ label: 'Edit', onSelect: () => {} }],
 *     rowMenuLabel: (row) => `Actions for ${row.code}`,
 *     onSort: ({ key, direction }) => {},
 *   });
 *   table.setLoading(); table.setRows(rows, { footer }); table.setEmpty(node); table.setError(node);
 *
 * `onOpen: (row) => {}` in place of rowHref opens a drawer from the same kind of row.
 */
import { h, icon } from '../lib/dom.js';
import { skeletonRows } from './states.js';
import { rowMenuButton } from './menu.js';
import { attachTooltip } from './tooltip.js';

/** Fits "LKR 99,999,999.00" in the bold type of a totals row. An amount must never lose its last digits. */
export const MONEY_WIDTH = '160px';
/** Fits "30 Nov 2026" on one line. */
export const DATE_WIDTH = '116px';

/**
 * @param {{label: string, columns: object[], rowKey?: (row: any) => any, rowHref?: (row: any) => string,
 *   onOpen?: (row: any) => void, rowMenu?: (row: any) => object[], rowMenuLabel?: (row: any) => string, sort?: {key: string, direction: string},
 *   onSort?: (sort: {key: string, direction: 'asc'|'desc'}) => void, density?: 'normal'|'dense'|'two-line',
 *   className?: string}} options
 */
export function dataTable({
  label, columns, rowKey = (row) => row.id, rowHref, onOpen, rowMenu, rowMenuLabel = () => 'Row actions', sort = null, onSort,
  density = 'normal', className = '',
}) {
  let currentSort = sort;
  let selectedKey = null;
  const hasMenu = Boolean(rowMenu);
  const columnCount = columns.length + (hasMenu ? 1 : 0);

  const headCells = columns.map((column) => {
    const cell = h('th', { scope: 'col', class: [column.num ? 'num' : '', column.className ?? ''], style: column.width ? { width: column.width } : undefined });
    if (column.sort && onSort) {
      const arrow = h('span', { class: 'sort-btn__icon' });
      const sorter = h('button', { class: 'sort-btn', type: 'button', onClick: () => {
        const direction = currentSort?.key === column.sort && currentSort.direction === 'asc' ? 'desc' : 'asc';
        currentSort = { key: column.sort, direction };
        paintSort();
        onSort(currentSort);
      } }, column.label, arrow);
      attachTooltip(sorter, () => `Sort by ${column.label}`);
      cell.append(sorter);
      cell.sortArrow = arrow;
      cell.sorter = sorter;
    } else cell.append(column.label);
    return cell;
  });
  if (hasMenu) headCells.push(h('th', { scope: 'col', class: 'cell-actions', style: { width: '48px' } }, h('span', { class: 'sr-only' }, 'Actions')));

  function paintSort() {
    columns.forEach((column, index) => {
      const cell = headCells[index];
      if (!cell.sortArrow) return;
      const on = currentSort?.key === column.sort;
      cell.setAttribute('aria-sort', on ? (currentSort.direction === 'asc' ? 'ascending' : 'descending') : 'none');
      cell.sortArrow.replaceChildren(icon(on ? (currentSort.direction === 'asc' ? 'arrow-up' : 'arrow-down') : 'chevrons-up-down', { size: 14 }));
    });
  }
  paintSort();

  const tbody = h('tbody');
  const tfoot = h('tfoot');
  const table = h('table', { class: ['table', `table--${density}`, className], 'aria-label': label },
    h('thead', null, h('tr', null, headCells)), tbody, tfoot);
  const state = h('div', { class: 'table-state', hidden: true });
  const wrap = h('div', { class: 'table-wrap', 'aria-live': 'polite' }, table, state);

  function showTable(visible) {
    table.hidden = !visible;
    state.hidden = visible;
    if (visible) state.replaceChildren();
    wrap.removeAttribute('aria-busy');
  }

  function buildRow(row) {
    const href = rowHref?.(row);
    const tr = h('tr', { class: [href || onOpen ? 'is-link' : '', row.isSummary ? 'table__summary' : ''], 'data-key': String(rowKey(row)) });
    columns.forEach((column) => {
      const content = column.cell(row);
      const td = h('td', { class: [column.num ? 'num' : '', column.className ?? ''] });
      if (column.primary && href) td.append(h('a', { class: 'row-link', href }, content));
      else if (column.primary && onOpen) td.append(h('button', { class: 'row-link', type: 'button', onClick: () => onOpen(row) }, content));
      else td.append(content ?? '');
      tr.append(td);
    });
    if (hasMenu) tr.append(h('td', { class: 'cell-actions' }, rowMenuButton(rowMenuLabel(row), () => rowMenu(row))));
    if (href || onOpen) {
      tr.addEventListener('click', (event) => {
        if (event.target.closest('a, button, input, select, textarea, label')) return;
        if (window.getSelection()?.toString()) return; // selecting text must not open the record
        if (href) window.location.hash = href;
        else onOpen(row);
      });
    }
    if (selectedKey !== null && String(rowKey(row)) === String(selectedKey)) tr.classList.add('is-selected');
    return tr;
  }

  const totalsRow = (totals, className = '') => h('tr', { class: className }, columns.map((column, index) => h('td', { class: [column.num ? 'num' : '', column.className ?? ''] },
    index === 0 ? totals.label : (totals.cells?.[column.key] ?? ''))), hasMenu ? h('td') : null);

  return {
    el: wrap,
    /** The element to focus or search inside. */
    table,
    setSelected(key) { selectedKey = key; },
    setSort(next) { currentSort = next; paintSort(); },
    setLoading() {
      showTable(true);
      wrap.setAttribute('aria-busy', 'true');
      tbody.replaceChildren(skeletonRows(columnCount));
      tfoot.replaceChildren();
    },
    /** footer: { label: 'Total of 32 rows', cells: { owned: '1,200' } }, computed by the main process over all matching rows. */
    setRows(rows, { footer } = {}) { this.setSections([{ title: null, rows }], { footer }); },
    /** Rows under headings, each with its own totals: [{ title, rows, footer }]. */
    setSections(sections, { footer } = {}) {
      showTable(true);
      tbody.replaceChildren(...sections.flatMap((section) => [
        ...(section.title ? [h('tr', { class: 'table__section' }, h('th', { scope: 'rowgroup', colspan: columnCount }, section.title))] : []),
        ...section.rows.map(buildRow),
        ...(section.footer ? [totalsRow(section.footer, 'table__summary')] : []),
      ]));
      tfoot.replaceChildren(...(footer ? [totalsRow(footer)] : []));
    },
    /** For the empty and no-results states: pass a node from emptyState(). */
    setEmpty(node) { showTable(false); state.replaceChildren(node); },
    /** For a failed load: pass a node from errorState(). */
    setError(node) { showTable(false); state.replaceChildren(node); },
  };
}
