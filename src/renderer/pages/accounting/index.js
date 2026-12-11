/**
 * Accounting (SCREENS section 20, Q25): the cash records that an accountant asks for. Payments are income and invoices
 * are not (F-09), so the invoiced total and the food estimate stand apart from the cash result.
 */
import { addMonths, formatMonth, monthEnd, monthOf, monthStart } from '/shared/dates.js';
import { banner } from '../../components/banner.js';
import { button, disable, iconButton } from '../../components/buttons.js';
import { noticeSlot } from '../../components/notices.js';
import { panel } from '../../components/panel.js';
import { errorState, skeleton } from '../../components/states.js';
import { dataTable, MONEY_WIDTH } from '../../components/table.js';
import { tabs } from '../../components/tabs.js';
import { api, detailsOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { money, pluralize } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { exportButtons, reportView } from '../reports/report-view.js';

const SUMMARY = 'monthly-summary';

const line = (label, value, { strong = false, note = null } = {}) => h('tr', { class: strong ? 'statement__result' : '' },
  h('th', { scope: 'row' }, label, note ? h('small', null, note) : null), h('td', { class: 'num' }, value));
const statement = (title, rows) => panel({ title, body: h('table', { class: 'statement', 'aria-label': title }, h('tbody', null, rows)) });

/** A minus sign alone is easy to miss, so a month that lost cash says it in words. */
const netNote = (cents) => (cents < 0 ? 'More was spent than received' : 'Received, less refunds and expenses');

function foodNote({ bookingCount, leftOut }) {
  if (bookingCount === 0) return 'No bookings with food this month';
  return `Internal estimate for ${pluralize(bookingCount - leftOut, 'booking')}${leftOut > 0 ? `. ${leftOut} left out, because a food cost is missing` : ''}`;
}

function summaryView(ctx, state) {
  state.month ??= monthOf(session.today);
  const title = h('div', { class: 'cal-bar__month', 'aria-live': 'polite' });
  const host = h('div', { class: 'stack' });
  const nav = h('div', { class: 'cal-bar__nav' });
  const el = h('div', { class: 'stack' }, nav, host);
  let latest = 0;
  const go = (month) => { state.month = month; load(); };

  function paintNav() {
    title.textContent = formatMonth(state.month);
    const next = iconButton({ icon: 'chevron-right', label: 'Next month', onClick: () => go(addMonths(state.month, 1)) });
    if (state.month >= monthOf(session.today)) disable(next, 'This is the latest month');
    nav.replaceChildren(iconButton({ icon: 'chevron-left', label: 'Previous month', onClick: () => go(addMonths(state.month, -1)) }), title, next,
      button({ label: 'This month', size: 'sm', onClick: () => go(monthOf(session.today)) }));
  }

  function draw({ cash, invoiced, foodEstimate, months }) {
    const table = dataTable({
      label: 'The last 12 months', density: 'dense', rowKey: (row) => row.month,
      columns: [
        { key: 'month', label: 'Month', cell: (row) => formatMonth(row.month) },
        ...[['receivedCents', 'Payments received'], ['refundedCents', 'Refunds paid'], ['expensesCents', 'Expenses paid'], ['netCents', 'Net cash result']]
          .map(([key, label]) => ({ key, label, num: true, width: MONEY_WIDTH, cell: (row) => money(row[key]) })),
      ],
    });
    table.setRows(months.toReversed());
    host.replaceChildren(
      h('div', { class: 'statements' },
        statement('Cash', [
          line('Payments received', money(cash.receivedCents)), line('Less: refunds paid', money(cash.refundedCents)), line('Less: expenses paid', money(cash.expensesCents)),
          line('Net cash result', money(cash.netCents), { strong: true, note: netNote(cash.netCents) }),
        ]),
        statement('Not cash', [
          line('Invoiced this month', money(invoiced.totalCents), { note: `${pluralize(invoiced.count, 'invoice')} issued. Not income until it is paid` }),
          line('Estimated food profit', foodEstimate.bookingCount > foodEstimate.leftOut ? money(foodEstimate.profitCents) : '-', { note: foodNote(foodEstimate) }),
        ])),
      panel({ title: `12 months up to ${formatMonth(state.month)}`, body: table.el, flush: true, className: 'panel--table' }));
  }

  async function load({ silent = false } = {}) {
    const mine = (latest += 1);
    paintNav();
    if (!silent) host.replaceChildren(skeleton({ rows: 8, label: 'Loading the summary' }));
    try {
      const summary = await api.reports.monthlySummary({ month: state.month });
      if (mine === latest && ctx.isCurrent()) draw(summary);
    } catch (error) {
      if (mine === latest && ctx.isCurrent()) host.replaceChildren(errorState({ title: 'Could not load the summary', details: detailsOf(error), onRetry: () => load() }));
    }
  }
  /** On paper and in Excel the summary is its table of 12 months. */
  const request = () => ({ key: 'monthly-net-cash', filters: { from: monthStart(addMonths(state.month, -11)), to: monthEnd(state.month) } });
  return { el, load, request, focusSearch: () => {} };
}

async function mountAccounting(ctx) {
  const { state } = ctx;
  state.filters ??= {};
  const notices = noticeSlot();
  let view = null;
  ctx.setHeader({ title: 'Accounting' });
  ctx.main.replaceChildren(skeleton({ rows: 8, label: 'Loading the accounts' }));
  let definitions;
  try {
    definitions = (await api.reports.list()).filter((definition) => definition.group === 'accounting');
  } catch (error) {
    if (ctx.isCurrent()) ctx.main.replaceChildren(errorState({ title: 'Could not load the accounts', details: detailsOf(error), onRetry: () => mountAccounting(ctx) }));
    return;
  }
  if (!ctx.isCurrent()) return;
  ctx.setHeader({ title: 'Accounting', actions: exportButtons(() => view.request(), notices) });

  const items = [{ id: SUMMARY, label: 'Monthly summary' }, ...definitions.map(({ key, title }) => ({ id: key, label: title }))];
  const wanted = ctx.query?.tab ?? state.tab;
  let loading = null;
  const strip = tabs({
    label: 'Accounting', items, active: items.some((item) => item.id === wanted) ? wanted : SUMMARY,
    onChange: (id, host) => {
      state.tab = id;
      notices.clear();
      state.filters[id] ??= {};
      view = id === SUMMARY ? summaryView(ctx, state.filters[id]) : reportView(ctx, { definition: definitions.find(({ key }) => key === id), state: state.filters[id] });
      host.replaceChildren(view.el);
      loading = view.load();
    },
  });
  ctx.main.replaceChildren(h('div', { class: 'list-page accounting' }, notices.el,
    banner({ tone: 'info', text: 'These figures come from payments received and expenses paid. They are not an audited profit and loss statement.' }),
    strip.el, strip.panel));
  ctx.shortcuts.set('find', () => view.focusSearch());
  ctx.on('data-changed', () => view.load({ silent: true }));
  ctx.on('day-changed', () => view.load({ silent: true }));
  strip.start();
  await loading;
}

export const routes = [{ path: '/accounting', title: 'Accounting', mount: mountAccounting }];
