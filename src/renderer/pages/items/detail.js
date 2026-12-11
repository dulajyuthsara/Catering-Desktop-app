/**
 * Item detail: the reference detail page. Header with breadcrumb and status labels, tabs that each load
 * their own data, a banner for stock conflicts, and actions that change state through the main process.
 */
import { MOVEMENT_LABELS } from '/shared/constants.js';
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { confirmDialog } from '../../components/dialog.js';
import { dateRangeField } from '../../components/fields.js';
import { openMenu } from '../../components/menu.js';
import { pager } from '../../components/pager.js';
import { definitionList, panel } from '../../components/panel.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { itemStatusLabels, statusPill } from '../../components/status.js';
import { dataTable } from '../../components/table.js';
import { tabs } from '../../components/tabs.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h, icon } from '../../lib/dom.js';
import { count, dateOrDash, displayName, formatDate, formatDateRange, formatTimestamp, money } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { openAdjustDialog } from './adjust-dialog.js';
import { openItemDialog } from './item-dialog.js';
import { itemTitle, lowStockText } from './shared.js';

export async function mountItemDetail(ctx) {
  const id = Number(ctx.params.id);
  ctx.setHeader({ title: 'Rental item', breadcrumbs: [{ label: 'Rental items', href: '#/items' }, { label: '...' }] });
  ctx.main.replaceChildren(skeleton({ rows: 6, label: 'Loading the item' }));
  const view = h('div', { class: 'stack' });
  let item = null;
  let tabControl = null;

  async function load() {
    try {
      item = await api.items.get({ id });
    } catch (error) {
      if (!ctx.isCurrent()) return;
      ctx.setHeader({ title: 'Rental item', breadcrumbs: [{ label: 'Rental items', href: '#/items' }, { label: 'Not found' }] });
      ctx.main.replaceChildren(h('div', { class: 'stretch' }, error.code === 'NOT_FOUND'
        ? emptyState({ icon: 'package', title: 'This item could not be found', text: 'It may have been deleted.', action: { label: 'Back to rental items', onClick: () => ctx.navigate('/items') } })
        : errorState({ title: 'Could not load this item', details: detailsOf(error), onRetry: load })));
      return;
    }
    if (!ctx.isCurrent()) return;
    paint();
  }

  function paint() {
    const more = button({ label: 'More', icon: 'ellipsis', 'aria-haspopup': 'menu', onClick: () => openMenu(more, [
      item.archivedAt
        ? { label: 'Restore item', icon: 'archive-restore', onSelect: () => setArchived(false) }
        : { label: 'Archive', icon: 'archive', onSelect: () => setArchived(true) },
      item.canDelete
        ? { label: 'Delete', icon: 'trash-2', danger: true, onSelect: () => remove() }
        : { label: 'Delete', icon: 'trash-2', disabled: true, reason: 'Used items are archived so history stays correct.' },
    ], { align: 'end', label: 'More actions' }) });
    ctx.setHeader({
      title: h('span', { class: 'truncate' }, itemTitle(item)),
      breadcrumbs: [{ label: 'Rental items', href: '#/items' }, { label: itemTitle(item) }],
      statusRow: h('div', { class: 'status-stack' }, ...itemStatusLabels(item)),
      actions: [
        button({ label: 'Edit', icon: 'pencil', variant: 'primary', onClick: () => openItemDialog({ item, onSaved: load }) }),
        button({ label: 'Adjust stock', onClick: () => openAdjustDialog({ item, onSaved: load }) }),
        more,
      ],
    });
    const conflict = item.conflicts?.length
      ? banner({
        tone: 'warning', title: 'Confirmed bookings need more than you have.',
        text: 'Call the customers to agree what to do.',
        // One line for each span of dates: the shortage is the same whichever booking you call first.
        children: [h('ul', null, item.conflicts.map((entry) => h('li', null,
          h('strong', null, `Short by ${count(entry.shortQty)} on ${formatDateRange(entry.from, entry.to)}`),
          h('ul', null, entry.bookings.map((booking) => h('li', { key: booking.bookingId },
            h('a', { href: `#/bookings/${booking.bookingId}` }, booking.ref),
            `, ${booking.customerName}, ${booking.customerPhone}: needs ${count(booking.quantity)}`))))))],
      })
      : null;
    tabControl = tabs({
      label: 'Item sections', active: tabControl?.current() ?? 'details',
      items: [{ id: 'details', label: 'Details' }, { id: 'stock', label: 'Stock' }, { id: 'availability', label: 'Availability' }, { id: 'bookings', label: 'Bookings', count: item.bookings.length }],
      onChange: (tabId, host) => { host.replaceChildren(); ({ details, stock, availability, bookings })[tabId](host); },
    });
    view.replaceChildren(...[conflict, tabControl.el, tabControl.panel].filter(Boolean));
    ctx.main.replaceChildren(view);
    tabControl.start();
  }

  const details = (host) => host.append(panel({
    title: 'Details', body: definitionList([
      ['Code', item.code], ['English name', item.nameEn], ['Sinhala name', item.nameSi, { lang: 'si' }],
      ['Category', h('span', null, displayName({ nameEn: item.categoryNameEn, nameSi: item.categoryNameSi }))],
      ['Description', item.description], ['Rental price per event', money(item.rentalPriceCents)],
      ['Replacement price', item.replacementPriceCents === null ? null : money(item.replacementPriceCents)],
      ['Low-stock warning', lowStockText(item.lowStockThreshold)],
      ['Status', item.archivedAt ? `Archived on ${formatTimestamp(item.archivedAt)}` : 'Active'],
    ]),
  }));

  function stock(host) {
    const figure = (label, value) => h('div', { class: 'figure' }, h('span', { class: 'figure__label' }, label), h('span', { class: 'figure__value' }, count(value)));
    const history = h('div');
    host.append(h('div', { class: 'stack' },
      h('div', { class: 'stock-figures' },
        figure('Total owned', item.ownedQty), figure('In store', item.onHandQty), figure('Out with customers', item.outQty),
        figure('Damaged', item.damagedQty), figure('Lost', item.lostQty), figure('Written off', item.writtenOffQty), figure('Free today', item.availableQty)),
      h('h2', { class: 'panel__title' }, 'Stock history'), history));
    let page = 1;
    const table = dataTable({
      label: 'Stock history', density: 'dense',
      columns: [
        { key: 'date', label: 'Date', width: '120px', cell: (row) => formatDate(row.movedOn) },
        { key: 'what', label: 'What happened', width: '200px', cell: (row) => MOVEMENT_LABELS[row.type] ?? row.type },
        { key: 'store', label: 'In store', num: true, width: '80px', cell: (row) => signed(row.onHandDelta) },
        { key: 'damaged', label: 'Damaged', num: true, width: '80px', cell: (row) => signed(row.damagedDelta) },
        { key: 'out', label: 'Out', num: true, width: '70px', cell: (row) => signed(row.outDelta) },
        { key: 'reason', label: 'Reason', cell: (row) => h('span', { class: 'truncate', title: row.reason }, row.reason) },
        { key: 'booking', label: 'Booking', width: '100px', cell: (row) => (row.bookingId ? h('a', { href: `#/bookings/${row.bookingId}` }, row.bookingRef) : '') },
        { key: 'who', label: 'By', width: '110px', cell: (row) => h('span', { class: 'truncate' }, row.operator) },
      ],
    });
    const pagerHost = h('div');
    history.append(table.el, pagerHost);
    table.el.style.maxHeight = '420px';
    async function loadHistory() {
      table.setLoading();
      try {
        const result = await api.items.movements({ itemId: id, page, pageSize: 25 });
        if (result.total === 0) table.setEmpty(emptyState({ icon: 'history', title: 'No stock changes yet', text: 'Buying, counting, repairs and trips appear here.' }));
        else table.setRows(result.rows);
        pagerHost.replaceChildren(pager({ page: result.page, pageSize: result.pageSize, total: result.total, onPage: (next) => { page = next; loadHistory(); }, onPageSize: () => {} }));
      } catch (error) {
        table.setError(errorState({ title: 'Could not load the stock history', details: detailsOf(error), onRetry: loadHistory }));
      }
    }
    loadHistory();
  }

  function availability(host) {
    const range = dateRangeField({ from: { name: 'from', label: 'From', value: session.today }, to: { name: 'to', label: 'Until', value: session.today }, caption: 'Both dates are included.' });
    const result = h('div', { 'aria-live': 'polite' });
    const check = button({ label: 'Check', variant: 'primary', onClick: async () => {
      if ([range.from.validate(), range.to.validate()].some(Boolean)) return;
      const [from, to] = [range.from.get(), range.to.get()];
      try {
        const found = (await api.items.list({ search: item.code, status: 'all', from, to, pageSize: 25 })).rows.find((row) => row.id === id);
        result.replaceChildren(found
          ? panel({ title: `${count(found.availableQty)} available for ${formatDateRange(from, to)}`, body: definitionList([
            ['In store now', count(found.onHandQty)], ['Most needed on one day', count(found.committedQty)], ['Available', count(found.availableQty)], ['That busiest day', dateOrDash(found.peakDate)],
          ]) })
          : banner({ tone: 'warning', text: 'This item was not found for those dates.' }));
      } catch (error) { result.replaceChildren(banner({ tone: 'danger', text: `${messageOf(error)} Nothing was changed.` })); }
    } });
    const grid = h('div', { class: 'avail-grid' }, (item.timeline ?? []).map((day) => h('div', { class: ['avail-cell', day.availableQty <= 0 ? 'is-short' : ''] },
      h('small', null, formatDate(day.date).replace(/ \d{4}$/, '')), h('strong', null, count(day.availableQty)))));
    host.append(h('div', { class: 'stack' },
      h('div', { class: 'row', style: { alignItems: 'flex-start' } }, range.el, h('div', { style: { paddingTop: '22px' } }, check)),
      result, h('h2', { class: 'panel__title' }, 'Free units each day, next 6 weeks'), grid));
  }

  function bookings(host) {
    if (item.bookings.length === 0) { host.append(emptyState({ icon: 'clipboard-list', title: 'Not on any booking', text: 'Confirmed bookings that use this item appear here.' })); return; }
    const table = dataTable({
      label: 'Bookings using this item', density: 'two-line',
      columns: [
        { key: 'ref', label: 'Booking', width: '100px', cell: (row) => h('a', { href: `#/bookings/${row.bookingId}` }, row.ref) },
        { key: 'customer', label: 'Customer', cell: (row) => h('span', { class: 'cell-stack' }, h('span', { class: 'truncate' }, row.customerName), h('small', null, row.customerPhone)) },
        { key: 'event', label: 'Event', cell: (row) => h('span', { class: 'cell-stack' }, h('span', { class: 'truncate' }, row.eventName), h('small', null, formatDate(row.eventDate))) },
        { key: 'dates', label: 'Equipment dates', width: '150px', cell: (row) => formatDateRange(row.dispatchDate, row.returnDate) },
        { key: 'qty', label: 'Booked', num: true, width: '80px', cell: (row) => count(row.quantity) },
        { key: 'out', label: 'Out now', num: true, width: '80px', cell: (row) => count(row.outQty) },
        { key: 'status', label: 'Status', width: '110px', cell: (row) => statusPill(row.status === 'confirmed' ? 'Confirmed' : row.status, 'info') },
      ],
    });
    host.append(table.el);
    table.setRows(item.bookings);
  }

  async function setArchived(value) {
    try {
      await api.items.setArchived({ id, archived: value });
      toast(`${itemTitle(item)} ${value ? 'archived' : 'restored'}.`);
      await load();
    } catch (error) { view.prepend(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.`, dismissible: true })); }
  }

  async function remove() {
    const ok = await confirmDialog({
      title: 'Delete this item?', text: 'It has never been used, so it can be removed completely.', confirmLabel: 'Delete item', danger: true,
    });
    if (!ok) return;
    try {
      await api.items.remove({ id });
      toast(`${itemTitle(item)} deleted.`);
      ctx.navigate('/items');
    } catch (error) { view.prepend(banner({ tone: 'danger', title: 'Not deleted.', text: `${messageOf(error)} Nothing was changed.`, dismissible: true })); }
  }

  ctx.on('data-changed', () => { if (item) load(); });
  await load();
}

const signed = (value) => (value === 0 || value === null ? '' : `${value > 0 ? '+' : ''}${count(value)}`);
void icon;
