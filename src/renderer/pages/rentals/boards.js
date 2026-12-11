/**
 * The two lists staff start from: what is waiting to be sent out (SCREENS 10) and what is out and must come back (SCREENS 11).
 * Rows, counts and "short in store" come from the main process. The page only words them (I-07, I-08).
 */
import { daysBetween } from '/shared/dates.js';
import { mountListPage } from '../../components/list-page.js';
import { statusPill } from '../../components/status.js';
import { DATE_WIDTH } from '../../components/table.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, formatDate, pluralize } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { customerCell, itemSummary } from '../bookings/shared.js';

/** Tab counts live under `rentals:counts`, with the loss counts nested. */
const counts = async () => { const all = await api.rentals.counts(); return { ...all, ...all.losses }; };

/** "410 units, 6 items" as a count, and the largest lines in words (staff read it out on the phone). */
const contentsCell = (units) => (row) => {
  return h('span', { class: 'cell-stack' },
    h('strong', null, `${pluralize(units(row), 'unit')}, ${pluralize(row.contents.length, 'item')}`),
    h('small', { class: 'truncate', title: itemSummary(row.contents, (line) => line.quantity) }, itemSummary(row.contents.slice(0, 3), (line) => line.quantity), row.contents.length > 3 ? ` and ${row.contents.length - 3} more` : ''));
};

/** Repeated in every row, so quiet: the page's one green button stays the only primary action. */
const openLink = (label, href) => h('a', { class: 'btn btn--secondary btn--sm', href }, label);
const actionColumn = (width, label, href) => ({ key: 'go', label: 'Action', width, className: 'cell-action', cell: (row) => openLink(label, href(row)) });

/**
 * Opens on the most urgent tab that has rows, unless the address names one (a link from the dashboard).
 * Only picks the tab: the numbers come from the main process.
 */
async function openOnUrgent(ctx, order) {
  if (ctx.query?.view) return;
  const all = await counts().catch(() => null);
  if (!all || !ctx.isCurrent()) return;
  ctx.state.view = order.find(([, key]) => all[key] > 0)?.[0] ?? order[0][0];
}
const bookingColumn = { key: 'ref', label: 'Booking', width: '92px', primary: true, cell: (row) => row.ref };
const customerColumn = { key: 'customer', label: 'Customer', cell: customerCell };

export async function mountDispatchBoard(ctx) {
  ctx.setHeader({ title: 'Send out' });
  await openOnUrgent(ctx, [['today', 'dispatchToday'], ['week', 'dispatchWeek'], ['all', 'dispatchAll']]);
  if (!ctx.isCurrent()) return;
  const list = mountListPage(ctx, {
    noun: 'bookings', label: 'Bookings waiting to be sent out', rowKey: (row) => row.bookingId, density: 'two-line',
    tabs: {
      key: 'view', label: 'Send out lists', counts,
      items: [{ id: 'today', label: 'Due today', count: 'dispatchToday' }, { id: 'week', label: 'Next 7 days', count: 'dispatchWeek' }, { id: 'all', label: 'All waiting', count: 'dispatchAll' }],
    },
    filters: [{ type: 'search', key: 'search', label: 'Search', placeholder: 'Search customer, phone or booking number' }],
    load: (query) => api.rentals.dispatchBoard(query),
    rowHref: (row) => `#/rentals/dispatch/${row.bookingId}`,
    columns: [
      bookingColumn, customerColumn,
      { key: 'event', label: 'Event date', width: DATE_WIDTH, cell: (row) => formatDate(row.eventDate) },
      { key: 'send', label: 'Send out on', width: DATE_WIDTH, cell: (row) => formatDate(row.dispatchDate) },
      { key: 'left', label: 'Still to send', width: '210px', cell: contentsCell((row) => row.remainingQty) },
      {
        key: 'store', label: 'In store now?', width: '150px',
        cell: (row) => (row.shortInStore > 0 ? statusPill('Short in store', 'danger') : statusPill('Enough in store', 'success')),
      },
      actionColumn('136px', 'Send out', (row) => `#/rentals/dispatch/${row.bookingId}`),
    ],
    empty: (state) => ({
      icon: 'truck', title: state.view === 'all' ? 'Nothing waiting to be sent out' : 'Nothing to send out in these days',
      text: state.view === 'all' ? 'Confirmed bookings with equipment show here.' : 'Open "All waiting" to see bookings with a later date.',
    }),
  });
  await list.ready;
}

/** Past the return date, in words. A date difference only: the main process decides what is overdue. */
const overdueCell = (row) => (row.isOverdue
  ? statusPill(`Overdue ${pluralize(daysBetween(row.returnDate, session.today), 'day')}`, 'danger')
  : h('span', { class: 'is-muted' }, '-'));

export async function mountReturnBoard(ctx) {
  ctx.setHeader({ title: 'Collect back' });
  await openOnUrgent(ctx, [['overdue', 'returnOverdue'], ['today', 'returnToday'], ['week', 'returnWeek'], ['all', 'returnAll']]);
  if (!ctx.isCurrent()) return;
  const list = mountListPage(ctx, {
    noun: 'bookings', label: 'Bookings with equipment out', rowKey: (row) => row.bookingId, density: 'two-line',
    tabs: {
      key: 'view', label: 'Collect back lists', counts,
      items: [
        { id: 'overdue', label: 'Overdue', count: 'returnOverdue' }, { id: 'today', label: 'Due today', count: 'returnToday' },
        { id: 'week', label: 'Next 7 days', count: 'returnWeek' }, { id: 'all', label: 'All out', count: 'returnAll' },
      ],
    },
    filters: [{ type: 'search', key: 'search', label: 'Search', placeholder: 'Search customer, phone or booking number' }],
    load: (query) => api.rentals.returnBoard(query),
    rowHref: (row) => `#/rentals/returns/${row.bookingId}`,
    columns: [
      bookingColumn, customerColumn,
      { key: 'back', label: 'Return date', width: DATE_WIDTH, cell: (row) => formatDate(row.returnDate) },
      { key: 'out', label: 'Units out', width: '210px', cell: contentsCell((row) => row.outQty) },
      {
        key: 'late', label: 'Overdue', width: '140px',
        cell: (row) => h('span', { class: 'status-stack' }, overdueCell(row), row.missingQty > 0 ? statusPill(`${count(row.missingQty)} missing`, 'warning') : null),
      },
      actionColumn('152px', 'Collect back', (row) => `#/rentals/returns/${row.bookingId}`),
    ],
    empty: (state) => ({
      icon: 'package-check', title: state.view === 'all' ? 'Nothing is out' : state.view === 'overdue' ? 'Nothing is overdue' : 'Nothing to collect in these days',
      text: state.view === 'all' ? 'Equipment sent out will show here until it is collected.' : 'Open "All out" to see everything that is with customers.',
    }),
  });
  await list.ready;
}
