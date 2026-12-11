/**
 * Missing & damaged (SCREENS 12): every unit that did not come back in good condition, until it is settled.
 * Open quantities, charge status and the deadline flag come from the main process (I-09 to I-11, F-11).
 */
import { mountListPage } from '../../components/list-page.js';
import { namePair } from '../../components/name-pair.js';
import { statusLabel, statusPill } from '../../components/status.js';
import { MONEY_WIDTH } from '../../components/table.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, formatDate, money } from '../../lib/format.js';
import { customerCell } from '../bookings/shared.js';
import { openChargeDialog, openConfirmLostDialog, openFoundDialog, openMarkReturnedDialog, openResolveDamageDialog, openWaiveDialog } from './loss-dialogs.js';

const counts = async () => (await api.rentals.counts()).losses;

/** What happened to the units so far, in words. Never colour alone. */
function statusCell(loss) {
  const parts = [
    loss.foundQty > 0 && `${count(loss.foundQty)} returned`, loss.confirmedLostQty > 0 && `${count(loss.confirmedLostQty)} confirmed lost`,
    loss.repairedQty > 0 && `${count(loss.repairedQty)} repaired`, loss.writtenOffQty > 0 && `${count(loss.writtenOffQty)} written off`,
    loss.recoveredQty > 0 && `${count(loss.recoveredQty)} found again${loss.recoveredDamagedQty > 0 ? ` (${count(loss.recoveredDamagedQty)} damaged)` : ''}`,
  ].filter(Boolean).join(', ');
  const main = loss.type === 'missing'
    ? (loss.openQty > 0 ? statusPill('Open', 'danger') : statusPill(loss.foundQty === loss.quantity ? 'Returned' : 'Confirmed lost', 'neutral'))
    : statusLabel('charge', loss.chargeStatus);
  return h('span', { class: 'cell-stack' }, h('span', { class: 'status-stack' }, statusLabel('loss', loss.type), main),
    loss.openQty > 0 ? h('small', null, `${count(loss.openQty)} still ${loss.type === 'missing' ? 'missing' : loss.type === 'damaged' ? 'damaged' : 'lost'}`) : null,
    parts ? h('small', { class: 'truncate', title: parts }, parts) : null);
}

const datesCell = (loss) => h('span', { class: 'cell-stack' },
  h('small', null, `Reported ${formatDate(loss.reportedOn)}`),
  loss.deadlineOn ? h('span', { class: 'status-stack' }, h('span', null, `Pay by ${formatDate(loss.deadlineOn)}`), loss.isPastDeadline ? statusPill('Past deadline', 'danger') : null) : null);

const priceCell = (loss) => (loss.replacementPriceCents === null
  ? h('span', { class: 'status-stack' }, statusPill('Price not set', 'warning'))
  : h('span', { class: 'cell-stack num' }, h('span', null, money(loss.replacementPriceCents)), h('small', null, 'each')));

/** The actions that make sense for this record now. Charging twice is never offered (F-11). */
function actionsOf(loss, { ctx, reload }) {
  const run = (open, extra = {}) => () => open({ loss, onSaved: reload, ...extra });
  const unpriced = loss.replacementPriceCents === null;
  const noPrice = { disabled: unpriced, reason: 'Set the replacement price in the item first' };
  const setPrice = { label: 'Set price in the item', icon: 'pencil', onSelect: () => ctx.navigate(`/items/${loss.itemId}`) };
  const openBooking = { label: 'Open booking', icon: 'clipboard-list', onSelect: () => ctx.navigate(`/bookings/${loss.bookingId}`) };
  const pending = loss.chargeStatus === 'pending';
  const items = [];
  if (loss.type === 'missing' && loss.openQty > 0) {
    items.push({ label: 'Mark returned', icon: 'package-check', onSelect: run(openMarkReturnedDialog) },
      { label: 'Confirm lost and charge', icon: 'banknote', ...noPrice, onSelect: run(openConfirmLostDialog, { decision: 'charge' }) },
      { label: 'Confirm lost without charge', icon: 'x', onSelect: run(openConfirmLostDialog, { decision: 'waive' }) },
      { label: 'Confirm lost, charge later', icon: 'clock', onSelect: run(openConfirmLostDialog, { decision: 'later' }) });
  }
  if (loss.type !== 'missing' && pending) {
    items.push({ label: 'Confirm charge', icon: 'banknote', ...noPrice, onSelect: run(openChargeDialog) }, { label: 'Do not charge', icon: 'x', onSelect: run(openWaiveDialog) });
  }
  if (loss.type === 'damaged' && loss.openQty > 0) {
    items.push({ label: 'Mark repaired', icon: 'check', onSelect: run(openResolveDamageDialog, { action: 'repair' }) },
      { label: 'Write off', icon: 'trash-2', danger: true, onSelect: run(openResolveDamageDialog, { action: 'write_off' }) });
  }
  if (loss.type === 'lost' && loss.openQty > 0) items.push({ label: 'Item found', icon: 'undo-2', onSelect: run(openFoundDialog) });
  if (unpriced && loss.type !== 'missing' && pending) items.push(setPrice);
  return [...items, ...(items.length > 0 ? [{ separator: true }] : []), openBooking];
}

const EMPTY = {
  missing: { icon: 'package-check', title: 'Nothing is missing', text: 'Equipment that was not handed back on the last collection shows here.' },
  open: { icon: 'circle-check', title: 'Nothing is damaged', text: 'Damaged or lost equipment with a charge or repair still to decide shows here.' },
  settled: { icon: 'archive', title: 'Nothing settled yet', text: 'Records that are charged, waived, returned or repaired show here.' },
};

export async function mountLosses(ctx) {
  ctx.setHeader({ title: 'Missing & damaged' });
  // Missing first. When nothing is missing, open on what is waiting for a decision (unless a link names a tab).
  if (!ctx.query?.view) {
    const all = await counts().catch(() => null);
    if (!ctx.isCurrent()) return;
    if (all) ctx.state.view = all.missing > 0 ? 'missing' : all.open > 0 ? 'open' : 'missing';
  }
  let list = null;
  const reload = () => list?.reload({ silent: true });
  list = mountListPage(ctx, {
    noun: 'records', label: 'Missing and damaged equipment', rowKey: (row) => row.id, density: 'two-line',
    tabs: {
      key: 'view', label: 'Missing and damaged lists', counts,
      items: [{ id: 'missing', label: 'Missing', count: 'missing' }, { id: 'open', label: 'To decide', count: 'open' }, { id: 'settled', label: 'Settled', count: 'settled' }],
    },
    filters: [
      { type: 'search', key: 'search', label: 'Search', placeholder: 'Search customer, phone, booking or item' },
      {
        type: 'select', key: 'itemId', number: true, label: 'Item', any: 'Any item',
        options: async () => (await api.items.pick({ search: '', limit: 100 })).map((item) => ({ value: item.id, label: [item.nameEn, item.nameSi].filter(Boolean).join(' / ') })),
      },
    ],
    load: (query) => api.rentals.losses(query),
    rowMenuLabel: (row) => `Actions for ${row.ref}`,
    rowMenu: (row) => actionsOf(row, { ctx, reload }),
    columns: [
      { key: 'customer', label: 'Customer', sort: 'customer', cell: customerCell },
      { key: 'booking', label: 'Booking', width: '92px', cell: (row) => h('a', { href: `#/bookings/${row.bookingId}` }, row.bookingRef) },
      { key: 'item', label: 'Item', cell: (row) => namePair(row) },
      { key: 'quantity', label: 'Quantity', num: true, width: '84px', cell: (row) => count(row.quantity) },
      { key: 'dates', label: 'Reported and deadline', sort: 'reported', width: '176px', cell: datesCell },
      { key: 'price', label: 'Replacement price', num: true, width: MONEY_WIDTH, cell: priceCell },
      { key: 'status', label: 'Status', width: '200px', cell: statusCell },
    ],
    empty: (state) => EMPTY[state.view] ?? EMPTY.missing,
  });
  await list.ready;
}
