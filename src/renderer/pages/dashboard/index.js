/**
 * Dashboard (SCREENS section 4): what needs a call or an action today, in one look. Each tile opens the list that it
 * counts, and each panel loads on its own.
 */
import { addDays, monthEnd, monthStart } from '/shared/dates.js';
import { button } from '../../components/buttons.js';
import { selectField } from '../../components/fields.js';
import { openMenu } from '../../components/menu.js';
import { errorState, skeleton } from '../../components/states.js';
import { statTile } from '../../components/tiles.js';
import { api, detailsOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { amount, count, formatDateWithDay, formatTime, pluralize } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { openCustomerDialog } from '../customers/customer-dialog.js';
import { openPaymentDialog } from '../payments/dialogs.js';
import { activityPanel, attentionPanel, chartPanels, comingUpPanel, owingPanel } from './panels.js';

const bookings = (units) => (units > 0 ? `from ${pluralize(units, 'booking')}` : 'none');

/** KI-05: units still to collect, with the units recorded as missing counted apart ("14 overdue, 3 missing"). */
function overdueHint({ overdueUnits, overdueMissingUnits, overdueBookings }) {
  if (overdueUnits === 0) return 'none';
  const missing = overdueMissingUnits > 0 ? `, ${count(overdueMissingUnits)} missing` : '';
  return `units overdue${missing}, from ${pluralize(overdueBookings, 'booking')}`;
}

function tilesOf(figures) {
  const { today, month, cash } = figures;
  const period = `from=${monthStart(month)}&to=${monthEnd(month)}`;
  return [
    { label: "Today's events", value: count(figures.eventsToday), hint: figures.firstTimeToday ? `first at ${formatTime(figures.firstTimeToday)}` : 'nothing left today', href: `#/bookings?eventFrom=${today}&eventTo=${today}` },
    { label: 'Upcoming events', value: count(figures.upcoming), hint: 'today and the next 7 days', href: `#/bookings?view=upcoming&eventTo=${addDays(today, 7)}` },
    { label: 'Confirmed bookings', value: count(figures.confirmed), hint: 'not completed yet', href: '#/bookings?view=confirmed' },
    { label: 'Equipment out now', value: count(figures.outUnits), hint: bookings(figures.outBookings), href: '#/rentals/returns' },
    { label: 'Due back today', value: count(figures.dueUnits), hint: bookings(figures.dueBookings), href: '#/rentals/returns?view=today' },
    { label: 'Overdue equipment', value: count(figures.overdueUnits - figures.overdueMissingUnits), hint: overdueHint(figures), alert: figures.overdueUnits > 0, href: '#/rentals/returns?view=overdue' },
    { label: 'Customers owe', value: amount(figures.owedCents), hint: `for ${pluralize(figures.owedCount, 'booking')}`, isMoney: true, href: '#/bookings?view=owes' },
    { label: 'Income this month', value: amount(cash.receivedCents), hint: cash.refundedCents > 0 ? 'before refunds' : 'payments received', isMoney: true, href: `#/payments?${period}` },
    { label: 'Expenses this month', value: amount(cash.expensesCents), hint: 'paid', isMoney: true, href: `#/expenses?${period}` },
    // A minus sign alone is easy to miss, so a loss is said in words.
    { label: 'Net cash this month', value: amount(Math.abs(cash.netCents)), hint: cash.netCents < 0 ? 'more spent than received' : 'after refunds and expenses', alert: cash.netCents < 0, isMoney: true, href: '#/accounting' },
  ].map(statTile);
}

function headerActions(ctx) {
  const go = (address) => () => ctx.navigate(address);
  const quick = [
    { label: 'Add customer', icon: 'users', run: () => openCustomerDialog({ onSaved: ({ id }) => ctx.navigate(`/customers/${id}`), onOpenExisting: ({ id }) => ctx.navigate(`/customers/${id}`) }) },
    { label: 'Record expense', icon: 'receipt', run: go('/expenses?record=1') },
    { label: 'Send out', icon: 'truck', run: go('/rentals/dispatch') },
    { label: 'Collect back', icon: 'package-check', run: go('/rentals/returns') },
  ];
  const more = button({ label: 'More', icon: 'ellipsis', className: 'quick--narrow', onClick: () => openMenu(more, quick.map(({ run, ...item }) => ({ ...item, onSelect: run })), { label: 'More actions' }) });
  return [
    ...quick.map(({ label, run }) => button({ label, className: 'quick--wide', onClick: run })), more,
    button({ label: 'Record payment', onClick: () => openPaymentDialog() }),
    button({ label: 'New booking', icon: 'plus', variant: 'primary', title: 'New booking (Ctrl+N)', onClick: go('/bookings/new') }),
  ];
}

async function mountDashboard(ctx) {
  ctx.state.months ??= '6';
  ctx.setHeader({ title: 'Dashboard', subtitle: formatDateWithDay(session.today), actions: headerActions(ctx) });
  ctx.shortcuts.set('new', () => ctx.navigate('/bookings/new'));

  const tiles = h('div', { class: 'dash__tiles' }, skeleton({ rows: 4, label: 'Loading figures' }));
  async function loadTiles() {
    try {
      const figures = await api.dashboard.summary();
      if (ctx.isCurrent()) tiles.replaceChildren(...tilesOf(figures));
    } catch (error) {
      if (ctx.isCurrent()) tiles.replaceChildren(errorState({ title: 'Could not load the figures', details: detailsOf(error), onRetry: loadTiles }));
    }
  }

  const months = selectField({ name: 'months', label: 'Months in the charts', options: [{ value: '6', label: 'Last 6 months' }, { value: '12', label: 'Last 12 months' }], value: ctx.state.months });
  const charts = chartPanels(ctx, { months: () => Number(ctx.state.months) });
  months.onChange(() => { if (months.get() !== ctx.state.months) { ctx.state.months = months.get(); charts.reload(); } });
  months.el.classList.add('field--inline');
  months.el.querySelector('.field__label').classList.add('sr-only');

  const lists = [attentionPanel(ctx), comingUpPanel(ctx), owingPanel(ctx), activityPanel(ctx)];
  const [attention, coming, owing, activity] = lists;
  ctx.main.replaceChildren(h('div', { class: 'dash' }, tiles,
    h('div', { class: 'dash__lists' }, h('div', { class: 'stack' }, attention.el, activity.el), h('div', { class: 'stack' }, coming.el, owing.el)),
    h('div', { class: 'dash__charts-head' }, h('h2', null, 'Trends'), months.el),
    h('div', { class: 'dash__charts' }, charts.els)));

  const reload = () => Promise.all([loadTiles(), charts.reload(), ...lists.map((panel) => panel.reload())]);
  ctx.on('data-changed', reload);
  ctx.on('backup-changed', attention.reload);
  ctx.on('day-changed', () => { ctx.setHeader({ title: 'Dashboard', subtitle: formatDateWithDay(session.today), actions: headerActions(ctx) }); reload(); });
  await reload();
}

export const routes = [{ path: '/dashboard', title: 'Dashboard', mount: mountDashboard }];
