/**
 * Not enough stock (Q9, I-05, I-06): the figures, who holds the items and their telephone numbers, and the choice.
 * Confirming anyway needs a written reason and is never the first or the filled button until staff choose it.
 */
import { banner } from '../../components/banner.js';
import { button, setBusy } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { textareaField } from '../../components/fields.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, formatDateRange, formatDateWithDay, pluralize } from '../../lib/format.js';

const FIGURES = [
  ['Total stock', 'usableQty'], ['Already taken', 'committedQty'], ['Available', 'availableQty'], ['You asked for', 'requestedQty'], ['Short by', 'shortQty'],
];

/** One short item. Also used on the booking page. */
export function shortageDetails(item) {
  return h('section', { class: 'shortage', 'aria-label': namePairText(item) },
    h('header', { class: 'shortage__head' }, namePair(item, { strong: true }), item.peakDate ? h('span', { class: 'is-muted' }, `Busiest day: ${formatDateWithDay(item.peakDate)}`) : null),
    h('dl', { class: 'shortage__figures' }, FIGURES.map(([label, key]) => h('div', { class: key === 'shortQty' ? 'is-short' : '' }, h('dt', null, label), h('dd', null, count(item[key]))))),
    item.holders.length > 0
      ? h('div', { class: 'shortage__holders' }, h('table', { class: 'table table--dense' },
        h('caption', { class: 'sr-only' }, 'Bookings holding these items on that day'),
        h('thead', null, h('tr', null, ['Booking', 'Event', 'Customer', 'Phone', 'Days', 'Holds'].map((label, index) => h('th', { scope: 'col', class: index === 5 ? 'num' : '' }, label)))),
        h('tbody', null, item.holders.map((holder) => h('tr', null,
          h('td', null, holder.ref), h('td', null, h('span', { class: 'truncate', title: holder.eventName }, holder.eventName)),
          h('td', null, h('span', { class: 'truncate', title: holder.customerName }, holder.customerName)), h('td', null, holder.customerPhone),
          h('td', null, formatDateRange(holder.dispatchDate, holder.returnDate)), h('td', { class: 'num' }, count(holder.quantity)))))))
      : h('p', { class: 'is-muted' }, 'No other booking holds this item. You do not own enough of it.'));
}

/**
 * @param {{items: object[], changed?: boolean, acceptLabel?: string,
 *   onAccept?: (override: {reason: string, seen: object[]}) => Promise<void>,
 *   onChangeQuantity: (item: object) => void, onChangeDates: () => void}} options
 *   Without onAccept the dialog only informs. onAccept may throw a newer STOCK_SHORTAGE: the figures are then replaced.
 */
export function openShortageDialog({ items, changed = false, acceptLabel = 'Confirm', onAccept, onChangeQuantity, onChangeDates }) {
  const notice = h('div');
  const list = h('div', { class: 'stack' });
  const acceptBox = h('div', { class: 'stack', hidden: true });
  const reason = textareaField({
    name: 'reason', label: 'Reason', rows: 2, maxLength: 400, hint: 'For example: the customer agreed to collect the rest on 13 Dec.',
    required: 'Reason is missing. Say why you are confirming with a shortage.',
  });
  acceptBox.append(banner({
    tone: 'warning', title: 'This promises more than you have.',
    text: 'The booking stays marked as short of stock until it is sorted out. Equipment that is not in the store still cannot be sent out.',
  }), reason.el);

  const leave = (then) => { dialog.close(); then(); };
  const changeQuantity = button({ label: 'Change quantity', onClick: () => leave(() => onChangeQuantity(items[0])) });
  const changeDates = button({ label: 'Change dates', onClick: () => leave(onChangeDates) });
  const start = button({ label: `${acceptLabel} anyway...`, variant: 'danger-outline', onClick: () => { acceptBox.hidden = false; dialog.setFooter([back, accept]); reason.focus(); } });
  const back = button({ label: 'Back', onClick: () => { acceptBox.hidden = true; choices(); changeQuantity.focus(); } });
  const accept = button({ label: `${acceptLabel} with shortage`, variant: 'danger', onClick: submit });
  const choices = () => dialog.setFooter([changeQuantity, changeDates, h('span', { class: 'spacer' }), ...(onAccept ? [start] : [button({ label: 'Close', onClick: () => dialog.close() })])]);

  function paint(isNewer) {
    notice.replaceChildren(...(isNewer ? [banner({ tone: 'danger', title: 'Stock changed while you were looking.', text: 'The figures below are new. Nothing was saved.' })] : []));
    list.replaceChildren(...items.map(shortageDetails));
  }

  async function submit() {
    if (reason.validate()) { reason.focus(); return; }
    setBusy(accept, true);
    try {
      await onAccept({ reason: reason.get(), seen: items.map(({ itemId, shortQty }) => ({ itemId, shortQty })) });
      dialog.close();
    } catch (error) {
      if (error.code === 'STOCK_SHORTAGE') { items = error.details.items; paint(true); notice.firstElementChild.focus(); }
      else notice.replaceChildren(banner({ tone: 'danger', title: 'Not saved.', text: messageOf(error) }));
    } finally {
      setBusy(accept, false);
    }
  }

  const dialog = openDialog({
    title: `Not enough stock for ${pluralize(items.length, 'item')}`, size: 'lg', dirty: () => reason.get().trim() !== '', initialFocus: changeQuantity,
    body: [notice, h('p', null, 'Other bookings use some of this stock on the same days. Call the customer to agree, then choose what to do.'), list,
      h('p', { class: 'form-note' }, 'Total stock counts units in the store and units with customers. Damaged units are not counted.'), acceptBox],
  });
  choices();
  paint(changed);
  return dialog;
}
