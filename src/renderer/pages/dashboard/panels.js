/** The lists and charts of the dashboard. Every figure, sentence and order comes from the main process. */
import { STATUS_LABELS } from '/shared/constants.js';
import { addDays, formatMonthShort } from '/shared/dates.js';
import { button } from '../../components/buttons.js';
import { barChart, columnChart, segmentedBar } from '../../components/charts.js';
import { livePanel } from '../../components/live-panel.js';
import { emptyState } from '../../components/states.js';
import { statusPill } from '../../components/status.js';
import { api } from '../../lib/api.js';
import { h, icon } from '../../lib/dom.js';
import { count, formatDate, formatDateWithDay, formatMonth, formatTime, money, timeOrDate } from '../../lib/format.js';
import { session } from '../../lib/session.js';

const FIRST_ALERTS = 6;
const FIRST_ENTRIES = 8;

const KINDS = { overdue: 'Overdue', missing: 'Missing', due_today: 'Due today', due_soon: 'Due soon', conflict: 'Short of stock', low_stock: 'Low stock', backup: 'Backup' };
const MOVES = {
  event: { icon: 'calendar-days', text: (entry) => `${entry.time ? `${formatTime(entry.time)} ` : ''}${entry.eventName}` },
  dispatch: { icon: 'truck', text: (entry) => `Send out ${count(entry.units)} units` },
  collect: { icon: 'package-check', text: (entry) => `Collect ${count(entry.units)} units` },
};
const allLink = (label, href) => h('a', { class: 'btn btn--quiet btn--sm', href }, label);

/** What needs a phone call (Q12). Phone numbers are here on purpose: the next step is to call. */
export function attentionPanel(ctx) {
  let showAll = false;
  const panel = livePanel({
    title: 'Needs attention', noun: 'reminders', rows: 6, flush: true, isCurrent: ctx.isCurrent, load: () => api.dashboard.attention(),
    render: ({ rows }) => {
      if (rows.length === 0) return { body: [emptyState({ icon: 'circle-check', title: 'Nothing needs attention today' })] };
      const shown = showAll ? rows : rows.slice(0, FIRST_ALERTS);
      return {
        actions: rows.length > FIRST_ALERTS ? [button({ label: showAll ? 'Show fewer' : `Show all ${rows.length}`, variant: 'quiet', size: 'sm', onClick: () => { showAll = !showAll; panel.reload(); } })] : [],
        body: [h('ul', { class: 'alerts' }, shown.map((alert) => h('li', null, h('a', { href: `#/${alert.route}` },
          h('span', { class: 'alerts__kind' }, statusPill(KINDS[alert.kind], alert.tone)),
          h('span', { class: 'alerts__text' }, h('strong', null, alert.title), h('span', null, alert.body, alert.phone ? ` Call ${alert.phone}.` : '')),
          icon('chevron-right')))))],
      };
    },
  });
  return panel;
}

const dayTitle = (date) => ({ [session.today]: 'Today', [addDays(session.today, 1)]: 'Tomorrow' }[date] ?? formatDateWithDay(date));

export const comingUpPanel = (ctx) => livePanel({
  title: 'Today and coming up', noun: 'the coming days', rows: 5, flush: true, isCurrent: ctx.isCurrent, load: () => api.dashboard.comingUp(),
  render: (entries) => {
    if (entries.length === 0) return { body: [emptyState({ icon: 'calendar-days', title: 'Nothing booked for the next 7 days', action: { label: 'New booking', icon: 'plus', onClick: () => ctx.navigate('/bookings/new') } })] };
    const shown = entries.slice(0, FIRST_ENTRIES);
    const days = [...new Set(shown.map((entry) => entry.date))];
    const left = entries.length - shown.length;
    return {
      actions: [allLink('Open calendar', '#/calendar')],
      body: [h('div', { class: 'agenda' }, days.map((date) => [
        h('h3', null, dayTitle(date)),
        h('ul', null, shown.filter((entry) => entry.date === date).map((entry) => h('li', null, h('a', { href: `#/bookings/${entry.bookingId}` },
          icon(MOVES[entry.kind].icon),
          h('span', { class: 'truncate' }, h('strong', null, MOVES[entry.kind].text(entry)), `, ${entry.customerName}`), h('span', { class: 'is-muted' }, entry.ref))))),
      ]), left > 0 ? h('p', { class: 'agenda__more' }, `${left} more in the calendar.`) : null)],
    };
  },
});

/** PC-18: an unpaid past event is a debt. An unpaid coming event usually is not one yet. */
export const owingPanel = (ctx) => livePanel({
  title: 'Customers who owe money', noun: 'balances', rows: 5, flush: true, isCurrent: ctx.isCurrent, load: () => api.dashboard.owing(),
  render: ({ rows, owedCount }) => (rows.length === 0
    ? { body: [emptyState({ icon: 'circle-check', title: 'Nobody owes money' })] }
    : {
      actions: [allLink(owedCount > rows.length ? `See all ${owedCount}` : 'See all', '#/bookings?view=owes')],
      body: [h('ul', { class: 'owing' }, rows.map((row) => h('li', null, h('a', { href: `#/bookings/${row.bookingId}?tab=money` },
        h('span', { class: 'cell-stack' }, h('strong', { class: 'truncate' }, row.customerName), h('small', { class: 'truncate' }, `${row.ref}, ${row.isPast ? 'past event' : 'upcoming event'} ${formatDate(row.eventDate)}`)),
        h('span', { class: 'num' }, money(row.outstandingCents))))))],
    }),
});

export const activityPanel = (ctx) => livePanel({
  title: 'Recent activity', noun: 'activity', rows: 5, flush: true, isCurrent: ctx.isCurrent, load: () => api.activity.list({ page: 1, pageSize: 6 }),
  render: ({ rows }) => (rows.length === 0
    ? { body: [emptyState({ icon: 'history', title: 'No activity yet' })] }
    : {
      actions: [allLink('See activity log', '#/activity')],
      body: [h('ol', { class: 'recent' }, rows.map((row) => h('li', null,
        h('span', { class: 'recent__when' }, timeOrDate(row.createdAt)),
        h('span', null, row.summary, row.entityRef && row.entityType !== 'settings' && !row.summary.includes(row.entityRef) ? ` (${row.entityRef})` : ''), h('span', { class: 'is-muted' }, row.operator))))],
    }),
});

const thousands = (cents) => count(Math.round(cents / 100));
const PAYMENT_COLORS = { paid: '--chart-paid', part_paid: '--chart-part', unpaid: '--chart-unpaid', in_credit: '--chart-credit' };

/** Four charts from one request. They follow the same number of months. */
export function chartPanels(ctx, { months }) {
  let request = null;
  const load = () => { request ??= api.dashboard.charts().finally(() => { request = null; }); return request; };
  const panel = (title, noun, build) => livePanel({
    title, noun, rows: 5, className: 'panel--chart', isCurrent: ctx.isCurrent, load,
    render: (charts) => {
      const chart = build(charts);
      return chart.el ? { body: [chart.el], actions: [chart.toggle] } : { body: [h('p', { class: 'chart__empty' }, chart)] };
    },
  });
  const point = (month, values) => ({ label: formatMonth(month), short: formatMonthShort(month).slice(0, 3), values });
  const panels = [
    panel('Income and expenses', 'income and expenses', ({ cash }) => {
      const rows = cash.slice(-months());
      if (rows.every((row) => row.receivedCents === 0 && row.expensesCents === 0)) return 'No payments or expenses recorded in these months.';
      return columnChart({
        label: 'Income and expenses by month', series: [{ label: 'Income', color: '--chart-income' }, { label: 'Expenses', color: '--chart-expense' }],
        rows: rows.map((row) => point(row.month, [row.receivedCents, row.expensesCents])), format: money, axisFormat: thousands,
        caption: `${session.currencySymbol}. Income is payments received, before refunds.`,
      });
    }),
    panel('Bookings confirmed', 'the booking trend', ({ bookings }) => {
      const rows = bookings.slice(-months());
      if (rows.every((row) => row.count === 0)) return 'No bookings confirmed in these months.';
      return columnChart({
        label: 'Bookings confirmed by month', series: [{ label: 'Bookings', color: '--emerald' }], whole: true,
        rows: rows.map((row) => point(row.month, [row.count])), format: count, caption: 'Counted in the month the customer confirmed.',
      });
    }),
    panel('Expenses this month', 'expense categories', ({ expenses }) => (expenses.length === 0 ? 'No expenses recorded this month.' : barChart({
      label: 'Expenses this month by category', rows: expenses.map((row) => ({ label: row.categoryName, value: row.amountCents })), color: '--chart-expense', format: money, head: ['Category', 'Amount'],
    }))),
    panel('Payment status', 'payment status', ({ payments }) => {
      const counts = new Map(payments.map((row) => [row.status, row.count]));
      const parts = Object.entries(PAYMENT_COLORS).map(([status, color]) => ({ label: STATUS_LABELS.payment[status].text, value: counts.get(status) ?? 0, color }));
      return parts.every((part) => part.value === 0) ? 'No confirmed bookings yet.' : segmentedBar({ label: 'Confirmed and completed bookings by payment', parts, format: count, head: ['Payment', 'Bookings'] });
    }),
  ];
  return { els: panels.map((entry) => entry.el), reload: () => panels.forEach((entry) => entry.reload()) };
}
