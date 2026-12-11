/**
 * One report on the screen: filters, table, totals and notes. Used by Reports and by Accounting (Q24, Q25).
 * Screen, Excel and PDF ask the main process for the same report with the same filters, so they cannot disagree.
 *
 *   const view = reportView(ctx, { definition, state });     // state keeps the filters while the program is open
 *   host.replaceChildren(view.el); view.load();
 *   view.request()                                           // { key, filters } for the two export operations
 */
import { PAYMENT_METHODS, STATUS_LABELS } from '/shared/constants.js';
import { button } from '../../components/buttons.js';
import { blankFilters, buildFilters } from '../../components/filters.js';
import { filterBar } from '../../components/filter-bar.js';
import { categoryFilterOptions, optionsOf } from '../../components/list-page.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { saveFile } from '../../components/notices.js';
import { emptyState, errorState } from '../../components/states.js';
import { dataTable } from '../../components/table.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { amount, count, formatDate, formatMonth } from '../../lib/format.js';
import { session } from '../../lib/session.js';

const FILTERS = {
  from: { type: 'dates', from: 'from', to: 'to', label: 'Period' },
  search: { type: 'search', key: 'search', label: 'Search this report', placeholder: 'Search' },
  method: { type: 'select', key: 'method', label: 'Method', any: 'Any method', options: optionsOf(PAYMENT_METHODS) },
  customerId: { type: 'pick', key: 'customerId', label: 'Customer', placeholder: 'All customers', search: (search) => api.customers.pick({ search }), optionText: (row) => row.name },
  itemId: { type: 'pick', key: 'itemId', label: 'Item', placeholder: 'All items', search: (search) => api.items.pick({ search }), optionText: namePairText },
  itemCategoryId: { type: 'select', key: 'itemCategoryId', label: 'Category', any: 'All categories', options: categoryFilterOptions('itemCategories') },
  expenseCategoryId: { type: 'select', key: 'expenseCategoryId', label: 'Category', any: 'All categories', options: async () => (await api.expenseCategories.list({ includeArchived: true })).map((row) => ({ value: row.id, label: row.name })) },
  bookingStatus: { type: 'select', key: 'bookingStatus', label: 'Booking status', any: 'Any booking status', options: optionsOf(STATUS_LABELS.booking) },
  paymentStatus: { type: 'select', key: 'paymentStatus', label: 'Payment status', any: 'Any payment status', options: optionsOf(STATUS_LABELS.payment) },
};

const NUMERIC = ['money', 'number', 'percent'];
const SHOW = { money: amount, number: count, percent: (value) => `${value}%`, date: formatDate, month: formatMonth, text: String, name: ({ en, si }) => namePair({ nameEn: en, nameSi: si }) };
const show = (type, value) => (value === null || value === undefined || value === '' ? '' : SHOW[type](value));

/** For sorting only. Names sort by what is read first. */
const sortValue = (type, value) => (type === 'name' ? value.en || value.si : value);
function inOrder(rows, { key, direction }, type) {
  const sign = direction === 'desc' ? -1 : 1;
  const isBlank = (value) => value === null || value === undefined || value === '';
  return rows.toSorted((a, b) => {
    const [left, right] = [sortValue(type, a[key]), sortValue(type, b[key])];
    if (isBlank(left) || isBlank(right)) return Number(isBlank(left)) - Number(isBlank(right)); // blanks stay last
    return sign * (typeof left === 'number' ? left - right : String(left).localeCompare(String(right), 'en', { numeric: true, sensitivity: 'base' }));
  });
}

function columnsOf(report, canSort) {
  return report.columns.map((column) => ({
    key: column.key, label: column.label, num: NUMERIC.includes(column.type), sort: canSort ? column.key : undefined, className: `col-${column.type}`,
    cell: (row) => {
      const content = show(column.type, row[column.key]);
      return column.link === 'booking' && row.bookingId && content ? h('a', { href: `#/bookings/${row.bookingId}` }, content) : content;
    },
  }));
}

const totalsOf = (report, totals, label) => (totals
  ? { label, cells: Object.fromEntries(report.columns.map((column) => [column.key, show(column.type, totals[column.key])])) }
  : undefined);

export function reportView(ctx, { definition, state }) {
  const filters = definition.filters.filter((key) => key !== 'to').map((key) => FILTERS[key]);
  const blank = { ...blankFilters(filters), ...definition.defaults };
  Object.assign(state, { ...blank, ...state });
  let latest = 0;
  let sort = null;

  const controls = buildFilters(filters, state, () => load());
  const isFiltered = () => Object.keys(blank).some((key) => state[key] !== blank[key]);
  const reset = () => { Object.assign(state, blank); for (const control of controls) control.sync(); load(); };
  const bar = filterBar({ noun: 'rows', controls: controls.map((control) => control.el), onClear: reset });
  const tableHost = h('div', { class: 'report__table' });
  const notes = h('div', { class: 'report__notes' });
  const el = h('div', { class: 'report' }, bar.el, tableHost, notes);

  const request = () => ({
    key: definition.key,
    filters: Object.fromEntries(Object.entries(state).filter(([key, value]) => key in blank && value !== '').map(([key, value]) => [key, key.endsWith('Id') ? Number(value) : value])),
  });

  function draw(report) {
    // The running balance of the cash book, and the first 500 of more rows, have only one right order.
    const canSort = !report.isShortened && !report.sections.some((section) => section.rows.some((row) => row.isSummary));
    if (!canSort) sort = null;
    const table = dataTable({
      label: report.title, density: 'dense', className: 'table--report', columns: columnsOf(report, canSort), rowKey: () => '', sort,
      onSort: canSort ? (next) => { sort = next; fill(); } : undefined,
    });
    const typeOf = (key) => report.columns.find((column) => column.key === key).type;
    const fill = () => table.setSections(
      report.sections.map((section) => ({
        title: section.title, rows: sort ? inOrder(section.rows, sort, typeOf(sort.key)) : section.rows,
        footer: totalsOf(report, section.totals, `Total, ${section.title}`),
      })),
      { footer: totalsOf(report, report.totals, 'Total') },
    );
    if (report.rowCount === 0 && !report.sections.some((section) => section.rows.length > 0)) {
      table.setEmpty(emptyState({
        icon: 'chart-column', title: 'Nothing to show for these filters', text: definition.filters.includes('from') ? 'Try a wider period or fewer filters.' : undefined,
        action: isFiltered() ? { label: 'Clear filters', onClick: reset } : undefined,
      }));
    } else fill();
    tableHost.replaceChildren(table.el);
    bar.setCount(report.rowCount);
    notes.replaceChildren(
      report.isShortened ? h('p', null, h('strong', null, 'Only the first 500 rows are shown.'), ' The totals, Excel and PDF contain all of them.') : '',
      h('p', null, [`Amounts in ${session.currencySymbol}.`, ...report.notes].join(' ')));
  }

  async function load({ silent = false } = {}) {
    const mine = (latest += 1);
    bar.setActive(isFiltered());
    if (!silent) {
      const waiting = dataTable({ label: definition.title, density: 'dense', columns: [{ key: 'a', label: ' ', cell: () => '' }, { key: 'b', label: ' ', cell: () => '' }, { key: 'c', label: ' ', cell: () => '' }] });
      waiting.setLoading();
      tableHost.replaceChildren(waiting.el);
    }
    try {
      const report = await api.reports.run(request());
      if (mine !== latest || !ctx.isCurrent()) return;
      // Whole months, and the usual period for an empty date, are decided by the main process. The fields show what was used.
      const used = { from: report.filters.from ?? state.from, to: report.filters.to ?? state.to };
      if (definition.filters.includes('from') && (used.from !== state.from || used.to !== state.to)) {
        Object.assign(state, used);
        for (const control of controls) control.sync();
        bar.setActive(isFiltered());
      }
      draw(report);
    } catch (error) {
      if (mine !== latest || !ctx.isCurrent()) return;
      bar.clearCount();
      notes.replaceChildren();
      tableHost.replaceChildren(h('div', { class: 'table-wrap' }, errorState({ title: 'Could not load this report', message: messageOf(error), details: detailsOf(error), onRetry: () => load() })));
    }
  }
  return { el, load, request, focusSearch: () => controls.find((control) => control.focus)?.focus() };
}

/** "Export to Excel" and "Save as PDF" for whatever `request()` gives at that moment. */
export const exportButtons = (request, notices) => [
  button({ label: 'Export to Excel', icon: 'file-spreadsheet', onClick: () => saveFile(() => api.reports.saveExcel(request()), notices) }),
  button({ label: 'Save as PDF', icon: 'file-down', onClick: () => saveFile(() => api.documents.savePdf({ kind: 'report', ...request() }), notices, 'Could not save the PDF.') }),
];
