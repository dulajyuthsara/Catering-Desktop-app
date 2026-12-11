/**
 * One booking (SCREENS section 7): everything about it, and the next step as the one filled button.
 * `booking.actions` comes from the main process, so a button is never offered for something it would refuse.
 */
import { discountLabel } from '/shared/money.js';
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openMenu } from '../../components/menu.js';
import { namePair, namePairInline } from '../../components/name-pair.js';
import { definitionList, panel } from '../../components/panel.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { statusLabel } from '../../components/status.js';
import { tabs } from '../../components/tabs.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, displayName, formatDateRange, formatDateWithDay, formatTime, formatTimestamp, money, pluralize } from '../../lib/format.js';
import { openPaymentDialog, openRefundDialog } from '../payments/dialogs.js';
import { completeBooking, openCancelDialog, openPreparationDialog, openReopenDialog, stageOf } from './actions.js';
import { historyTab, moneyTab, tripsTab } from './detail-tabs.js';
import { addedCharges, balanceSentence, estimateList, simpleTable } from './shared.js';
import { shortageDetails } from './shortage-dialog.js';
import { openQuotationDialog } from '../invoices/document.js';

const crumbs = (label) => [{ label: 'Bookings', href: '#/bookings' }, { label }];
const lines = (text) => (text ? h('span', { class: 'pre-line' }, text) : '');
export async function mountBookingDetail(ctx) {
  const id = Number(ctx.params.id);
  let booking = null;
  let tabControl = null;
  const problems = h('div');
  ctx.setHeader({ title: 'Booking', breadcrumbs: crumbs('...') });
  ctx.main.replaceChildren(skeleton({ rows: 8, label: 'Loading the booking' }));

  async function load() {
    try {
      booking = await api.bookings.get({ id });
    } catch (error) {
      if (!ctx.isCurrent()) return;
      ctx.setHeader({ title: 'Booking', breadcrumbs: crumbs('Not found') });
      ctx.main.replaceChildren(h('div', { class: 'stretch' }, error.code === 'NOT_FOUND'
        ? emptyState({ icon: 'clipboard-list', title: 'This booking could not be found', action: { label: 'Back to bookings', onClick: () => ctx.navigate('/bookings') } })
        : errorState({ title: 'Could not load this booking', details: detailsOf(error), onRetry: load })));
      return;
    }
    if (ctx.isCurrent()) paint();
  }

  async function attempt(action) {
    problems.replaceChildren();
    try { await action(); } catch (error) {
      problems.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: messageOf(error), dismissible: true, action: error.isStale ? { label: 'Reload', onClick: load } : undefined }));
      ctx.main.scrollTop = 0;
    }
  }

  /** Every step that is possible now, in order of how likely it is. The first one becomes the filled button. */
  function steps() {
    const { actions, status } = booking;
    const go = (path) => () => ctx.navigate(path);
    const pay = { label: 'Record payment', icon: 'banknote', run: () => openPaymentDialog({ booking }) };
    const edit = { label: 'Edit', icon: 'pencil', run: go(`/bookings/${id}/edit`) };
    const preview = { label: 'Preview invoice', icon: 'file-text', run: go(`/invoices/preview/${id}`) };
    const list = [
      actions.confirm && { label: 'Confirm booking', icon: 'check', run: go(`/bookings/${id}/edit?step=review`) },
      actions.collect && { label: 'Collect back', icon: 'package-check', run: go(`/rentals/returns/${id}`) },
      actions.dispatch && { label: 'Send out', icon: 'truck', run: go(`/rentals/dispatch/${id}`) },
      actions.recordPayment && booking.outstandingCents > 0 && pay,
      (actions.editDraft || actions.amend) && edit,
      actions.complete && { label: 'Mark completed', icon: 'circle-check', run: () => attempt(() => completeBooking(booking)) },
      actions.issueInvoice && preview,
    ].filter(Boolean);
    const active = booking.invoices.find((invoice) => !invoice.isVoid);
    return {
      list,
      rest: [
        active && { label: `Open invoice ${active.number}`, icon: 'file-text', onSelect: go(`/invoices/${active.id}`) },
        actions.updatePreparation && { label: 'Food preparation', icon: 'utensils', onSelect: () => openPreparationDialog({ booking }) },
        actions.recordPayment && booking.outstandingCents <= 0 && { label: 'Record payment', icon: 'banknote', onSelect: pay.run },
        actions.refund && { label: 'Record refund', icon: 'undo-2', onSelect: () => openRefundDialog({ booking }) },
        actions.quote && { label: 'Quotation (print or PDF)', icon: 'printer', onSelect: () => openQuotationDialog(id, booking.ref) },
        status === 'confirmed' && !actions.complete && { label: 'Mark completed', icon: 'circle-check', disabled: true, reason: 'See what is left to do below' },
        actions.reopen && { label: 'Reopen booking', icon: 'undo-2', onSelect: () => openReopenDialog({ booking }) },
        { label: 'Copy as new booking', icon: 'copy', onSelect: go(`/bookings/new?copy=${id}`) },
        actions.cancel && { separator: true },
        actions.cancel && { label: 'Cancel booking', icon: 'x', danger: true, onSelect: () => openCancelDialog({ booking }) },
      ].filter(Boolean),
    };
  }

  function paintHeader() {
    const { list, rest } = steps();
    const shown = list.slice(0, 3);
    const hidden = list.slice(3).map(({ label, icon, run }) => ({ label, icon, onSelect: run }));
    const more = button({ label: 'More', icon: 'ellipsis', 'aria-haspopup': 'menu', onClick: () => openMenu(more, [...hidden, ...rest], { align: 'end', label: 'More actions' }) });
    const fact = (label, node) => h('span', { class: 'status-fact' }, h('span', { class: 'status-fact__label' }, label), node);
    ctx.setHeader({
      title: `${booking.ref}  ${booking.eventName}`, breadcrumbs: crumbs(booking.ref),
      statusRow: h('div', { class: 'status-facts' },
        fact('Booking', statusLabel('booking', booking.displayStatus)),
        booking.hasCatering ? fact('Food', statusLabel('catering', booking.cateringStatus)) : null,
        booking.hasRental ? fact('Equipment', statusLabel('rental', booking.isOverdue ? 'overdue' : booking.rentalStatus)) : null,
        booking.status === 'draft' ? null : fact('Payment', statusLabel('payment', booking.paymentStatus)),
        booking.status === 'draft' ? null : fact('Invoice', statusLabel('invoice', booking.invoiceStatus))),
      actions: [more, ...shown.slice(1).map((step) => button({ label: step.label, onClick: step.run })), ...shown.slice(0, 1).map((step) => button({ label: step.label, icon: step.icon, variant: 'primary', onClick: step.run }))],
    });
  }

  /** The full shortage banner on Overview; one line with a link on the other tabs, so it does not push the page down. */
  function shortageNotice(tab) {
    if (booking.shortages.length === 0) return null;
    const draft = booking.status === 'draft';
    if (tab !== 'overview') {
      return banner({
        tone: 'warning', title: draft ? 'Not enough stock for these dates.' : 'Confirmed with a shortage.',
        text: `${pluralize(booking.shortages.length, 'item')} short.`, action: { label: 'See details', onClick: () => tabControl.select('overview') },
      });
    }
    const accepted = booking.overrides.at(-1);
    return banner({
      tone: 'warning', title: draft ? 'Not enough stock for these dates at the moment.' : 'Confirmed with a shortage.',
      text: accepted ? `Accepted on ${formatTimestamp(accepted.createdAt)} by ${accepted.operator}. Reason: ${accepted.reason}` : 'Call the customers to agree what to do.',
      children: [h('details', null, h('summary', null, `Show ${pluralize(booking.shortages.length, 'item')}`), booking.shortages.map(shortageDetails))],
    });
  }

  function notices() {
    return [
      booking.changedPrices > 0 ? banner({
        tone: 'info', text: `${pluralize(booking.changedPrices, 'price')} changed in the catalogue since this draft was saved. The draft keeps its prices.`,
        action: { label: 'Use current prices', onClick: () => attempt(async () => { await api.bookings.refreshPrices({ id, version: booking.version }); toast('Draft updated to current prices.'); }) },
      }) : null,
      booking.invoiceStatus === 'outdated' ? banner({ tone: 'warning', text: 'This booking changed after its invoice was issued. Open the invoice to revise it or add a supplementary invoice.' }) : null,
      booking.cancellation ? banner({ tone: 'info', title: 'Cancelled', text: `on ${formatTimestamp(booking.cancelledAt)} by ${booking.cancellation.operator}. Reason: ${booking.cancellation.reason}` }) : null,
      booking.status === 'confirmed' && booking.completionBlockers.length > 0 && booking.isOverdue
        ? banner({ tone: 'danger', title: 'Equipment is overdue.', text: `Call ${booking.customerName} on ${booking.customerPhone}.` }) : null,
    ].filter(Boolean);
  }

  function overview(host) {
    const foodEstimate = booking.cateringEstimate;
    // Stock and trips are per item, so every unit is listed here. Units in sets are paid on the set line (ADR 0011).
    const equipment = booking.rentals.map((line) => [
      line.setQty > 0 ? h('span', { class: 'cell-stack' }, namePair(line), h('small', null, line.setQty === line.quantity ? 'All in sets' : `${count(line.setQty)} in sets`)) : namePair(line),
      count(line.quantity), count(line.dispatchedQty), count(line.returnedGoodQty + line.returnedDamagedQty), count(line.outQty),
      line.quantity > line.setQty ? money(line.unitPriceCents) : '', line.quantity > line.setQty ? money(line.lineCents) : 'In sets',
    ]);
    const sets = booking.sets.map((set) => [
      h('span', { class: 'cell-stack' }, h('strong', null, namePairInline(set)),
        h('small', { class: 'plate-items' }, set.items.map((item) => `${count(item.quantity)} ${displayName(item)}`).join(', '))),
      count(set.quantity), money(set.unitPriceCents), money(set.lineCents),
    ]);
    const food = booking.menus.map((menu) => [
      h('span', { class: 'cell-stack' }, h('strong', null, menu.name),
        h('small', { class: 'plate-items' }, menu.items.flatMap((item, index) => [index > 0 ? ', ' : '', namePairInline(item), item.portions > 1 ? ` x ${item.portions}` : ''])),
        menu.notes ? h('small', null, menu.notes) : null),
      count(menu.servings), money(menu.agreedPriceCents), money(menu.lineCents),
    ]);
    const total = (label, cents, { strong = false } = {}) => [label, strong ? h('strong', null, money(cents)) : money(cents)];
    const charges = [
      booking.cateringTotalCents > 0 && total('Food', booking.cateringTotalCents), booking.rentalTotalCents > 0 && total('Equipment', booking.rentalTotalCents),
      booking.transportChargeCents > 0 && total('Transport', booking.transportChargeCents), ...booking.extras.map((extra) => total(extra.description, extra.amountCents)),
      booking.discountCents > 0 && [discountLabel(booking), `Less ${money(booking.discountCents)}`], total('Agreed price', booking.contractTotalCents, { strong: true }),
    ].filter(Boolean);
    host.append(h('div', { class: 'page-cols' },
      h('div', { class: 'stack' },
        panel({ title: 'Customer and event', body: definitionList([
          ['Customer', h('a', { href: `#/customers/${booking.customerId}` }, booking.customerName)], ['Phone', [booking.customerPhone, booking.customerPhoneAlt].filter(Boolean).join(', ')],
          ['Event date', `${formatDateWithDay(booking.eventDate)}${booking.requiredTime ? `, needed by ${formatTime(booking.requiredTime)}` : ''}`],
          ['Place', lines(booking.venue)], ['Guests', booking.guestCount ? count(booking.guestCount) : ''],
          ...(booking.transportRequired || booking.transportNote ? [['Transport', lines(booking.transportNote || 'Needed')]] : []),
          ...(booking.instructions ? [['Internal instructions', lines(booking.instructions)]] : []),
        ]) }),
        booking.hasCatering ? panel({
          title: 'Food', flush: true,
          actions: booking.actions.updatePreparation ? [button({ label: `Preparation: ${stageOf(booking).label}`, size: 'sm', onClick: () => openPreparationDialog({ booking }) })] : [],
          body: [simpleTable({ label: 'Food', head: ['Plate', 'Plates', 'Plate price', 'Total'], numeric: [1, 2, 3], rows: food, className: 'food-table' }),
            booking.cateringInstructions ? h('p', { class: 'panel__note pre-line' }, `Food instructions: ${booking.cateringInstructions}`) : null],
        }) : null,
        booking.rentals.length > 0 ? panel({
          title: `Equipment, ${formatDateRange(booking.dispatchDate, booking.returnDate)}`, flush: true,
          body: [
            sets.length > 0 ? simpleTable({ label: 'Equipment sets', head: ['Set', 'Sets', 'Price per set', 'Total'], numeric: [1, 2, 3], rows: sets }) : null,
            simpleTable({ label: 'Equipment', head: ['Item', 'Booked', 'Sent', 'Collected', 'Still out', 'Price per event', 'Total'], numeric: [1, 2, 3, 4, 5, 6], rows: equipment, className: 'equipment-table' }),
          ],
        }) : null),
      h('div', { class: 'stack' },
        panel({ title: 'Price', body: definitionList(charges) }),
        booking.status === 'draft' ? null : panel({ title: 'Money', body: [
          definitionList([
            ...addedCharges(booking).map(([label, cents]) => [label, money(cents)]), ...(booking.creditsCents > 0 ? [['Credits', `Less ${money(booking.creditsCents)}`]] : []),
            ['To pay', money(booking.billableCents)], ['Received', money(booking.receivedCents)],
          ]),
          h('p', { class: ['money-result', booking.outstandingCents > 0 ? 'is-owed' : ''] }, booking.paymentStatus === 'no_charge' ? 'Nothing to pay' : balanceSentence(booking.outstandingCents)),
        ] }),
        booking.status === 'confirmed' && booking.completionBlockers.length > 0
          ? panel({ title: 'Left to do', body: h('ul', { class: 'todo-list' }, booking.completionBlockers.map((text) => h('li', null, text))) }) : null,
        booking.hasCatering ? h('details', { class: 'estimate' }, h('summary', null, 'Estimated food profit (internal)'), estimateList(foodEstimate, booking.cateringTotalCents)) : null)));
  }

  const shortageSlot = h('div');

  function paint() {
    paintHeader();
    const active = tabControl?.current() ?? ctx.state.tab ?? 'overview';
    const scroll = ctx.main.scrollTop;
    const tripCount = booking.trips.dispatches.length + booking.trips.returns.length;
    const host = { booking, ctx, attempt, reload: load };
    const build = { overview, trips: (element) => tripsTab(element, host), money: (element) => moneyTab(element, host), history: (element) => historyTab(element, host) };
    tabControl = tabs({
      label: 'Booking sections', active,
      items: [
        { id: 'overview', label: 'Overview' }, { id: 'trips', label: 'Equipment trips', count: tripCount || undefined },
        { id: 'money', label: 'Money', count: booking.payments.length || undefined }, { id: 'history', label: 'History' },
      ],
      onChange: (tab, element) => { ctx.state.tab = tab; shortageSlot.replaceChildren(...[shortageNotice(tab)].filter(Boolean)); element.replaceChildren(); build[tab](element); },
    });
    ctx.main.replaceChildren(problems, shortageSlot, ...notices(), tabControl.el, tabControl.panel);
    tabControl.start();
    ctx.main.scrollTop = scroll;
  }

  ctx.on('data-changed', load);
  ctx.on('day-changed', load);
  await load();
  if (booking && ctx.query.tab) tabControl.select(['trips', 'money', 'history'].includes(ctx.query.tab) ? ctx.query.tab : 'overview');
}
