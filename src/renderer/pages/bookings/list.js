/** The bookings list (SCREENS section 5): find any booking and see where it stands. */
import { STATUS_LABELS } from '/shared/constants.js';
import { button } from '../../components/buttons.js';
import { mountListPage, optionsOf } from '../../components/list-page.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { money } from '../../lib/format.js';
import { openPaymentDialog } from '../payments/dialogs.js';
import { openCancelDialog } from './actions.js';
import { bookingColumns } from './shared.js';

const without = (labels, ...keys) => Object.fromEntries(Object.entries(labels).filter(([key]) => !keys.includes(key)));

const EMPTY = {
  drafts: { icon: 'clipboard-list', title: 'No drafts', text: 'A draft is a booking the customer has not confirmed. It sets no stock aside.' },
  confirmed: { icon: 'clipboard-list', title: 'No confirmed bookings', text: 'Confirmed bookings stay here until they are completed.' },
  upcoming: { icon: 'calendar-days', title: 'No upcoming events', text: 'Confirmed bookings with a coming event date show here.' },
  out: { icon: 'truck', title: 'Nothing is out', text: 'Bookings with equipment at the customer show here.' },
  owes: { icon: 'banknote', title: 'Nobody owes money', text: 'Bookings that are not paid in full show here.' },
};

export async function mountBookingList(ctx) {
  const create = () => ctx.navigate('/bookings/new');
  ctx.setHeader({ title: 'Bookings', actions: [button({ label: 'New booking', icon: 'plus', variant: 'primary', title: 'New booking (Ctrl+N)', onClick: create })] });

  const list = mountListPage(ctx, {
    noun: 'bookings', label: 'Bookings', onNew: create, className: 'bookings-table',
    tabs: {
      key: 'view', label: 'Booking lists', counts: () => api.bookings.counts(),
      items: [
        { id: 'all', label: 'All', count: 'allBookings' }, { id: 'drafts', label: 'Drafts', count: 'drafts' }, { id: 'confirmed', label: 'Confirmed', count: 'confirmed' }, { id: 'upcoming', label: 'Upcoming', count: 'upcoming' },
        { id: 'out', label: 'Out now', count: 'out' }, { id: 'owes', label: 'Owes money', count: 'owes' },
      ],
    },
    filters: [
      { type: 'search', key: 'search', label: 'Search bookings', placeholder: 'Search customer, phone, number or event' },
      { type: 'dates', from: 'eventFrom', to: 'eventTo', label: 'Event dates' },
      { type: 'select', key: 'status', label: 'Booking status', any: 'Any status', options: optionsOf(STATUS_LABELS.booking) },
      { type: 'select', key: 'rental', label: 'Equipment', any: 'Any equipment', options: optionsOf(without(STATUS_LABELS.rental, 'not_applicable')) },
      { type: 'select', key: 'payment', label: 'Payment', any: 'Any payment', options: optionsOf(without(STATUS_LABELS.payment, 'no_charge')) },
      { type: 'check', key: 'shortage', label: 'Short of stock' },
    ],
    load: (query) => api.bookings.list(query),
    columns: bookingColumns(),
    rowHref: (row) => `#/bookings/${row.id}`,
    rowMenuLabel: (row) => `Actions for ${row.ref}`,
    rowMenu: (row) => {
      const isOpen = row.status === 'draft' || row.status === 'confirmed';
      const isBilled = row.status === 'confirmed' || row.status === 'completed';
      return [
        { label: 'Open', icon: 'clipboard-list', onSelect: () => ctx.navigate(`/bookings/${row.id}`) },
        ...(isOpen ? [{ label: 'Edit', icon: 'pencil', onSelect: () => ctx.navigate(`/bookings/${row.id}/edit`) }] : []),
        ...(row.status === 'confirmed' && row.remainingQty > 0 ? [{ label: 'Send out', icon: 'truck', onSelect: () => ctx.navigate(`/rentals/dispatch/${row.id}`) }] : []),
        ...(row.outQty > 0 ? [{ label: 'Collect back', icon: 'package-check', onSelect: () => ctx.navigate(`/rentals/returns/${row.id}`) }] : []),
        ...(isBilled ? [{ label: 'Record payment', icon: 'banknote', onSelect: () => openPaymentDialog({ booking: row }) }] : []),
        { label: 'Copy as new booking', icon: 'copy', onSelect: () => ctx.navigate(`/bookings/new?copy=${row.id}`) },
        ...(isOpen ? [{ separator: true }, { label: 'Cancel booking', icon: 'x', danger: true, onSelect: () => list.attempt(async () => openCancelDialog({ booking: await api.bookings.get({ id: row.id }) })) }] : []),
      ];
    },
    footer: ({ totals }) => ({ label: 'Total', cells: { customer: h('small', { class: 'is-muted nowrap' }, 'Drafts and cancelled not counted'), total: money(totals.contractCents), owes: money(totals.owedCents) } }),
    empty: (state) => EMPTY[state.view] ?? {
      icon: 'clipboard-list', title: 'No bookings yet', text: 'A booking records what a customer wants: food, equipment or both.',
      action: { label: 'New booking', icon: 'plus', onClick: create },
    },
  });
  await list.ready;
}
