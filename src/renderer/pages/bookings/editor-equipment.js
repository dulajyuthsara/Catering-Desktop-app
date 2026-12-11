/**
 * Editor step 3, equipment. The price is for the whole event: days never change it (Q4, Q5, F-02). The days decide
 * only what is available. Equipment back on the morning of the last day may go out again that day (PC-20).
 */
import { iconButton } from '../../components/buttons.js';
import { checkField, dateField, dateRangeField, quantityField } from '../../components/fields.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { combobox } from '../../components/pickers.js';
import { emptyState } from '../../components/states.js';
import { statusPill } from '../../components/status.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, displayName, money } from '../../lib/format.js';

/** "10 Chair, 2 Buffet table": what one set holds. */
const contentsText = (items) => items.map((item) => `${count(item.quantity)} ${displayName(item) || item.itemCode}`).join(', ');

export function createEquipmentStep({ initial, bookingId, changed, showShortage }) {
  let lines = [];
  let periodTouched = initial.rentalStart !== null;
  const range = dateRangeField({
    from: { name: 'rentalStart', label: 'Equipment needed from', value: initial.rentalStart ?? '' }, to: { name: 'rentalEnd', label: 'Until', value: initial.rentalEnd ?? '' },
    caption: 'Equipment that comes back on a day can go out again that day. The price does not change with the number of days. Rentals are usually 2 to 6 days.',
  });
  const isOther = (key, usual) => initial[key] !== null && initial[key] !== initial[usual];
  const otherDays = checkField({ name: 'otherDays', label: 'Send out earlier, or collect later, than these days', checked: isOther('dispatchDate', 'rentalStart') || isOther('returnDate', 'rentalEnd') });
  const dispatchDate = dateField({ name: 'dispatchDate', label: 'Send out on', value: initial.dispatchDate ?? '', optional: true });
  const returnDate = dateField({ name: 'returnDate', label: 'Collect on', value: initial.returnDate ?? '', optional: true });
  const otherBox = h('div', { class: 'form-grid' }, dispatchDate.el, returnDate.el);
  const paintOther = () => { otherBox.hidden = !otherDays.get(); };
  otherDays.onChange(() => {
    if (otherDays.get()) { if (!dispatchDate.get()) dispatchDate.set(range.from.get()); if (!returnDate.get()) returnDate.set(range.to.get()); }
    paintOther();
    changed();
  });
  for (const field of [range.from, range.to]) field.onChange(() => { periodTouched = true; changed(); });
  for (const field of [dispatchDate, returnDate]) field.onChange(changed);
  paintOther();

  const body = h('tbody');
  const table = h('div', { class: 'table-scroll panel' }, h('table', { class: 'table table--lines line-table', 'aria-label': 'Equipment on this booking' },
    h('thead', null, h('tr', null, ['Item', 'Quantity', 'Stock', 'Price per event', 'Total', ''].map((label, index) => h('th', { scope: 'col', class: [1, 3, 4].includes(index) ? 'num' : '' }, label || h('span', { class: 'sr-only' }, 'Remove'))))), body));
  const none = emptyState({ icon: 'package', title: 'No equipment on this booking', text: 'Skip this step for food only.' });
  const general = h('p', { class: 'line-error', role: 'alert', hidden: true });
  // ADR 0011, PC-32: sets the owner made, at the owner's price. Their units join the item lines for stock.
  let sets = [];
  const setBody = h('tbody');
  const setTable = h('div', { class: 'table-scroll panel' }, h('table', { class: 'table table--lines line-table', 'aria-label': 'Equipment sets on this booking' },
    h('thead', null, h('tr', null, ['Set', 'Number of sets', 'Stock', 'Price per set', 'Total', ''].map((label, index) => h('th', { scope: 'col', class: [1, 3, 4].includes(index) ? 'num' : '' }, label || h('span', { class: 'sr-only' }, 'Remove'))))), setBody));
  const hasEquipment = () => lines.length > 0 || sets.length > 0;
  const paint = () => { table.hidden = lines.length === 0; setTable.hidden = sets.length === 0; none.hidden = hasEquipment(); };
  const stockDays = () => {
    const from = (otherDays.get() && dispatchDate.get()) || range.from.get();
    const to = (otherDays.get() && returnDate.get()) || range.to.get();
    return from && to && from <= to ? { from, to } : {};
  };

  function addLine(source) {
    const line = { itemId: source.itemId, short: null };
    line.quantity = quantityField({ name: 'quantity', label: `Quantity of ${namePairText(source)}`, value: source.quantity ?? null, min: 1, required: 'Quantity is missing.' });
    line.quantity.el.querySelector('label').classList.add('sr-only');
    line.quantity.onChange(changed);
    line.price = h('td', { class: 'num' }, money(source.unitPriceCents));
    line.total = h('td', { class: 'num' }, '');
    line.stock = h('td');
    line.el = h('tr', null,
      h('td', null, h('span', { class: 'cell-stack' }, namePair(source), h('small', null, source.itemCode, source.dispatchedQty > 0 ? `, ${count(source.dispatchedQty)} already sent${source.setQty > 0 ? ', sets included' : ''}` : ''))),
      h('td', null, line.quantity.el), line.stock, line.price, line.total,
      h('td', null, iconButton({ icon: 'x', label: `Remove ${namePairText(source)}`, onClick: () => { lines = lines.filter((other) => other !== line); line.el.remove(); paint(); changed(); picker.focus(); } })));
    lines.push(line);
    body.append(line.el);
    paint();
    return line;
  }

  const has = (item) => lines.some((line) => line.itemId === item.id);
  const picker = combobox({
    name: 'item', label: 'Add rental item', minChars: 0, placeholder: 'Type an item name or code', optionKey: (item) => item.id, optionText: namePairText,
    search: (search) => api.items.pick({ search, limit: 30, ...stockDays(), ...(bookingId() ? { bookingId: bookingId() } : {}) }),
    emptyText: (query) => (query ? `No item found for "${query}".` : 'There are no rental items. Add them under Rental items first.'), isDisabled: has,
    renderOption: (item) => [namePair(item), h('span', { class: 'cell-stack num' }, h('span', null, money(item.rentalPriceCents)), h('small', null, has(item) ? 'On this booking' : `${count(item.availableQty)} available`))],
  });
  picker.onChange(() => {
    const item = picker.get();
    if (!item) return;
    const line = addLine({ itemId: item.id, itemCode: item.code, nameEn: item.nameEn, nameSi: item.nameSi, unitPriceCents: item.rentalPriceCents, quantity: null });
    picker.set(null);
    line.quantity.focus();
    changed();
  });
  for (const line of initial.rentals) addLine(line);

  function addSet(source) {
    const line = { setId: source.setId, items: source.items };
    line.quantity = quantityField({ name: 'setQuantity', label: `Number of ${source.nameEn || source.nameSi}`, value: source.quantity ?? null, min: 1, required: 'Number of sets is missing.' });
    line.quantity.el.querySelector('label').classList.add('sr-only');
    line.quantity.onChange(changed);
    line.price = h('td', { class: 'num' }, money(source.unitPriceCents));
    line.total = h('td', { class: 'num' }, '');
    line.stock = h('td');
    line.contents = h('small', null, contentsText(source.items));
    line.el = h('tr', null,
      h('td', null, h('span', { class: 'cell-stack' }, namePair(source), line.contents)),
      h('td', null, line.quantity.el), line.stock, line.price, line.total,
      h('td', null, iconButton({ icon: 'x', label: `Remove ${namePairText(source)}`, onClick: () => { sets = sets.filter((other) => other !== line); line.el.remove(); paint(); changed(); setPicker.focus(); } })));
    sets.push(line);
    setBody.append(line.el);
    paint();
    return line;
  }

  const hasSet = (set) => sets.some((line) => line.setId === set.id);
  const setPicker = combobox({
    name: 'set', label: 'Add equipment set', minChars: 0, placeholder: 'Type a set name', optionKey: (set) => set.id, optionText: namePairText,
    search: (search) => api.equipmentSets.pick({ search, limit: 30 }),
    emptyText: (query) => (query ? `No set found for "${query}".` : 'There are no equipment sets. Make them under Equipment sets.'), isDisabled: hasSet,
    renderOption: (set) => [h('span', { class: 'cell-stack' }, namePair(set), h('small', null, contentsText(set.items))),
      h('span', { class: 'cell-stack num' }, h('span', null, money(set.priceCents)), h('small', null, hasSet(set) ? 'On this booking' : 'per set'))],
  });
  setPicker.onChange(() => {
    const set = setPicker.get();
    if (!set) return;
    const line = addSet({ setId: set.id, nameEn: set.nameEn, nameSi: set.nameSi, unitPriceCents: set.priceCents, items: set.items, quantity: 1 });
    setPicker.set(null);
    line.quantity.focus();
    changed();
  });
  for (const set of initial.sets ?? []) addSet(set);
  paint();

  const isCountable = (line) => line.quantity.get() >= 1;
  const orNull = (field) => field.get() || null;

  return {
    id: 'equipment',
    el: h('div', { class: 'stack' }, range.el, h('div', null, otherDays.el, otherBox), general, table, setTable, none,
      h('div', { class: 'form-grid' }, h('div', null, picker.el), h('div', null, setPicker.el))),
    read: ({ lenient = false } = {}) => {
      const rentals = lines.filter((line) => !lenient || isCountable(line)).map((line) => ({ itemId: line.itemId, quantity: line.quantity.get(), unitPriceCents: null }));
      // A set keeps the price agreed for it, and a new one takes the set's price (null).
      const chosenSets = sets.filter((line) => !lenient || isCountable(line)).map((line) => ({ setId: line.setId, quantity: line.quantity.get(), unitPriceCents: null }));
      // Food only: the days that were filled in by themselves mean nothing.
      if (!hasEquipment()) return { rentals, sets: chosenSets, rentalStart: null, rentalEnd: null, dispatchDate: null, returnDate: null };
      const other = otherDays.get();
      return { rentals, sets: chosenSets, rentalStart: orNull(range.from), rentalEnd: orNull(range.to), dispatchDate: other ? orNull(dispatchDate) : null, returnDate: other ? orNull(returnDate) : null };
    },
    isComplete: () => lines.every(isCountable) && sets.every(isCountable),
    problems: () => [
      ...(hasEquipment() ? [['rentalStart', range.from], ['rentalEnd', range.to]] : []), ...(hasEquipment() && otherDays.get() ? [['dispatchDate', dispatchDate], ['returnDate', returnDate]] : []),
      ...lines.map((line, index) => [`rentals.${index}.quantity`, line.quantity]),
      ...sets.map((line, index) => [`sets.${index}.quantity`, line.quantity]),
    ].map(([field, control]) => ({ step: 'equipment', field, message: control.validate() })).filter((problem) => problem.message),
    locate(field) {
      const set = /^sets\.(\d+)/.exec(field);
      if (set && sets[Number(set[1])]) {
        const line = sets[Number(set[1])];
        // A set has no price to type here: its price problem is shown beside the set.
        return /quantity$/.test(field) ? line.quantity : { setError: (message) => line.quantity.setError(message), focus: () => line.quantity.focus() };
      }
      const line = /^rentals\.(\d+)/.exec(field);
      if (line && lines[Number(line[1])]) return lines[Number(line[1])].quantity;
      return { rentalStart: range.from, rentalEnd: range.to, dispatchDate, returnDate }[field]
        ?? { setError: (message) => { general.hidden = !message; general.textContent = message ?? ''; }, focus: () => picker.focus() };
    },
    apply({ rentals, sets: quotedSets = [], pricing, stock }) {
      const byItem = new Map(stock.items.map((item) => [item.itemId, item]));
      for (const line of sets) { line.total.textContent = ''; line.stock.replaceChildren(); }
      sets.filter(isCountable).forEach((line, index) => {
        if (quotedSets[index]?.setId !== line.setId) return;
        line.price.textContent = money(quotedSets[index].unitPriceCents);
        line.total.textContent = money(pricing.setLineCents[index]);
        // The contents the booking will keep: its own copy, or the catalogue's for a new set.
        line.items = quotedSets[index].items;
        line.contents.textContent = contentsText(line.items);
        const checked = line.items.map((item) => byItem.get(item.itemId)).filter(Boolean);
        if (checked.length === 0) return;
        const short = checked.filter((item) => item.shortQty > 0);
        line.stock.replaceChildren(h('span', { class: 'line-stock' },
          short.length > 0 ? statusPill(`Short: ${short.map((item) => displayName(item)).join(', ')}`, 'danger') : statusPill('Enough', 'success'),
          short.length > 0 ? h('button', { class: 'link-button', type: 'button', onClick: () => showShortage() }, 'See details') : null));
      });
      for (const line of lines) { line.total.textContent = ''; line.stock.replaceChildren(); }
      lines.filter(isCountable).forEach((line, index) => {
        if (rentals[index]?.itemId !== line.itemId) return;
        line.price.textContent = money(rentals[index].unitPriceCents);
        line.total.textContent = money(pricing.rentalLineCents[index]);
        const item = byItem.get(line.itemId);
        if (!item) return;
        const isShort = item.shortQty > 0;
        line.stock.replaceChildren(h('span', { class: 'line-stock' },
          isShort ? statusPill(`Short by ${count(item.shortQty)}`, 'danger') : statusPill('Enough', 'success'), h('small', null, `${count(item.availableQty)} available`),
          isShort ? h('button', { class: 'link-button', type: 'button', onClick: () => showShortage() }, 'See details') : null));
      });
    },
    /** The equipment days follow the event date until staff choose other days. */
    followEvent(date) {
      if (periodTouched || !date) return;
      range.from.set(date);
      range.to.set(date);
    },
    focusQuantity: (itemId) => (lines.find((line) => line.itemId === itemId)
      ?? sets.find((line) => line.items.some((item) => item.itemId === itemId)) ?? lines[0] ?? sets[0])?.quantity.focus(),
    focusDates: () => range.from.focus(),
    focus: () => picker.focus(),
  };
}
