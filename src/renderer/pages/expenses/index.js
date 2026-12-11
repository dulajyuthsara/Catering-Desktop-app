/**
 * Expenses (SCREENS 19, Q20, Q24): general business costs, never linked to an event. Entries are never edited or
 * deleted. A mistake is corrected or reversed with a reason, and both stay in the list.
 */
import { PAYMENT_METHODS } from '/shared/constants.js';
import { monthEnd, monthOf, monthStart } from '/shared/dates.js';
import { button } from '../../components/buttons.js';
import { mountListPage, optionsOf } from '../../components/list-page.js';
import { noticeSlot, saveFile } from '../../components/notices.js';
import { DATE_WIDTH, MONEY_WIDTH } from '../../components/table.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, formatDate, money } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { openExpenseCategories } from './categories.js';
import { openCorrectDialog, openRecordDialog, openReverseDialog } from './dialogs.js';

/** Recorded, Reversed (this entry was cancelled), Reversal (the entry that cancels), Correction (replaces another). */
function statusOf(row) {
  if (row.reversedById) return { text: 'Reversed', note: row.replacedByRef ? `Replaced by ${row.replacedByRef}` : `By ${row.reversedByRef}` };
  if (row.type === 'reversal') return { text: 'Reversal', note: `Of ${row.reversesRef}` };
  if (row.replacesId) return { text: 'Correction', note: `Of ${row.replacesRef}` };
  return { text: 'Recorded', note: '' };
}

const twoLines = (first, second) => h('span', { class: 'cell-stack' }, h('span', { class: 'truncate', title: first }, first), second ? h('small', { class: 'truncate', title: second }, second) : null);

async function mountExpenses(ctx) {
  let list = null;
  const summary = h('p', { class: 'summary-line', 'aria-live': 'polite' });
  async function paintSummary() {
    try {
      const month = await api.expenses.thisMonth();
      if (!ctx.isCurrent()) return;
      summary.replaceChildren('This month ', h('strong', null, money(month.totalCents)), ` across ${count(month.count)} ${month.count === 1 ? 'expense' : 'expenses'}`);
    } catch { summary.textContent = ''; }
  }
  const reload = () => { list?.reload({ silent: true }); paintSummary(); };
  const record = () => openRecordDialog({ onSaved: reload });

  ctx.setHeader({
    title: 'Expenses',
    actions: [
      button({ label: 'Export to Excel', icon: 'file-spreadsheet', onClick: () => exportTo('excel') }),
      button({ label: 'Save as PDF', icon: 'file-down', onClick: () => exportTo('pdf') }),
      button({ label: 'Categories', icon: 'tags', onClick: () => openExpenseCategories({ onChanged: reload }) }),
      button({ label: 'Record expense', icon: 'plus', variant: 'primary', title: 'Record expense (Ctrl+N)', onClick: record }),
    ],
  });

  // First visit: this month, as SCREENS 19 says. After that the person's own dates stay while the program is open.
  if (ctx.state.from === undefined && !ctx.query?.from) {
    const month = monthOf(session.today);
    Object.assign(ctx.state, { from: monthStart(month), to: monthEnd(month) });
  }

  const notices = noticeSlot();

  /** The filters of the list, as the report wants them. Excel and PDF hold exactly what is on screen. */
  const reportFilters = () => {
    const { state } = list;
    return Object.fromEntries([['from', state.from], ['to', state.to], ['search', state.search], ['method', state.method], ['expenseCategoryId', state.categoryId && Number(state.categoryId)]]
      .filter(([, value]) => value));
  };
  const exportTo = (kind) => saveFile(() => (kind === 'excel'
    ? api.reports.saveExcel({ key: 'expense-ledger', filters: reportFilters() })
    : api.documents.savePdf({ kind: 'report', key: 'expense-ledger', filters: reportFilters() })), notices, 'Could not save the expenses.');

  list = mountListPage(ctx, {
    noun: 'expenses', label: 'Expenses', onNew: record, above: h('div', { class: 'list-above' }, summary, notices.el),
    filters: [
      { type: 'search', key: 'search', label: 'Search expenses', placeholder: 'Description or reference' },
      { type: 'dates', from: 'from', to: 'to', label: 'Dates' },
      { type: 'select', key: 'categoryId', label: 'Category', any: 'All categories', options: async () => (await api.expenseCategories.list({ includeArchived: true })).map((row) => ({ value: row.id, label: row.name })), number: true },
      { type: 'select', key: 'method', label: 'Paid by', any: 'Any method', options: optionsOf(PAYMENT_METHODS) },
    ],
    defaultSort: { key: 'date', direction: 'desc' },
    load: (query) => api.expenses.list(query),
    onLoaded: paintSummary,
    rowMenuLabel: (row) => `Actions for ${row.ref}`,
    rowMenu: (row) => {
      const locked = row.reversedById || row.type === 'reversal';
      const reason = row.type === 'reversal' ? 'This is a reversal' : 'Already reversed';
      return [
        locked ? { label: 'Correct', icon: 'pencil', disabled: true, reason } : { label: 'Correct', icon: 'pencil', onSelect: async () => openCorrectDialog({ expense: row, onSaved: reload }) },
        locked ? { label: 'Reverse', icon: 'undo-2', disabled: true, reason } : { label: 'Reverse', icon: 'undo-2', danger: true, onSelect: () => openReverseDialog({ expense: row, onSaved: reload }) },
      ];
    },
    columns: [
      { key: 'date', label: 'Date', sort: 'date', width: DATE_WIDTH, cell: (row) => formatDate(row.entryDate) },
      { key: 'category', label: 'Category', sort: 'category', width: '150px', cell: (row) => h('span', { class: 'truncate', title: row.categoryName }, row.categoryName) },
      { key: 'description', label: 'Description', primary: true, cell: (row) => twoLines(row.description, `${row.ref}${row.reason ? `. ${row.reason}` : ''}`) },
      { key: 'method', label: 'Paid by', width: '130px', cell: (row) => twoLines(PAYMENT_METHODS[row.method], row.reference) },
      { key: 'status', label: 'Status', width: '130px', cell: (row) => { const { text, note } = statusOf(row); return twoLines(text, note); } },
      { key: 'amount', label: 'Amount', sort: 'amount', num: true, width: MONEY_WIDTH, cell: (row) => h('span', { class: row.reversedById ? 'is-muted' : '' }, money(row.signedCents)) },
    ],
    footer: ({ totals }) => ({ label: 'Total', cells: { amount: money(totals.totalCents) } }),
    empty: {
      icon: 'receipt', title: 'No expenses in this period', text: 'Record what the business pays for, such as vegetables, transport and staff.',
      action: { label: 'Record expense', icon: 'plus', onClick: record },
    },
  });
  await list.ready;
  // The dashboard opens #/expenses?record=1. Once per arrival: a reload of the list never reaches this line.
  if (ctx.query?.record === '1' && ctx.isCurrent()) record();
}

export const routes = [{ path: '/expenses', title: 'Expenses', mount: mountExpenses }];
