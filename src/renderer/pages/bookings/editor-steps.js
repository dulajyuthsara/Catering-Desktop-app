/** Editor step 1, customer and event, and step 4, price and review. */
import { formatShare } from '/shared/money.js';
import { button, iconButton } from '../../components/buttons.js';
import { checkField, dateField, moneyField, quantityField, segmentedField, textareaField, textField } from '../../components/fields.js';
import { namePairInline } from '../../components/name-pair.js';
import { definitionList, panel } from '../../components/panel.js';
import { combobox } from '../../components/pickers.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, displayName, formatDate, formatDateRange, formatDateWithDay, formatTime, money, pluralize } from '../../lib/format.js';
import { openCustomerDialog } from '../customers/customer-dialog.js';
import { simpleTable } from './shared.js';

const NO_FIELD = { setError() {}, focus() {} };

export function createEventStep({ initial, changed, onEventDate, onProblem }) {
  const choose = async (id) => { try { customer.set(await api.customers.get({ id })); } catch (error) { onProblem(error); } };
  const customer = combobox({
    name: 'customerId', label: 'Customer', required: 'Customer is missing. Search for one or add a new customer.', placeholder: 'Type a name or phone number', value: initial.customer,
    optionKey: (entry) => entry.id, optionText: (entry) => entry.name, search: (search) => api.customers.pick({ search, limit: 8 }), emptyText: (query) => `No customer found for "${query}".`,
    renderOption: (entry) => [h('span', { class: 'cell-stack' }, h('span', null, entry.name), h('small', null, entry.phone)), h('small', { class: 'is-muted' }, entry.lastEventDate ? `Last event ${formatDate(entry.lastEventDate)}` : 'No events yet')],
    renderChosen: (entry) => h('p', { class: 'field-note' }, [entry.phone, entry.phoneAlt, entry.address].filter(Boolean).join(', ')),
    addNew: { label: 'Add new customer', onSelect: (name) => openCustomerDialog({ name: /\d{5}/.test(name) ? '' : name, onSaved: (saved) => choose(saved.id), onOpenExisting: (found) => choose(found.id), existingLabel: (found) => `Use ${found.name}` }) },
  });
  const fields = {
    customerId: customer,
    eventName: textField({ name: 'eventName', label: 'Event name or type', value: initial.eventName, placeholder: 'For example: Perera wedding', required: 'Event name is missing. Enter a name or type, such as Wedding.', maxLength: 160 }),
    eventDate: dateField({ name: 'eventDate', label: 'Event date', value: initial.eventDate ?? '', required: 'Event date is missing. Choose the day of the event.' }),
    requiredTime: textField({ name: 'requiredTime', label: 'Time needed', type: 'time', value: initial.requiredTime ?? '', hint: 'When the food or equipment must be ready.' }),
    guestCount: quantityField({ name: 'guestCount', label: 'Number of guests', value: initial.guestCount, min: 1, optional: true, unit: 'guests' }),
    venue: textareaField({ name: 'venue', label: 'Event place', value: initial.venue, optional: true, rows: 2, maxLength: 400 }),
    transportRequired: checkField({ name: 'transportRequired', label: 'Transport is needed', checked: initial.transportRequired }),
    transportNote: textareaField({ name: 'transportNote', label: 'Delivery details', value: initial.transportNote, optional: true, rows: 2, maxLength: 400, hint: 'A note only. Enter any charge in the last step.' }),
    instructions: textareaField({ name: 'instructions', label: 'Internal instructions', value: initial.instructions, optional: true, rows: 2, maxLength: 2000, hint: 'For staff. Not printed on invoices.' }),
  };
  const paint = () => { fields.transportNote.el.hidden = !fields.transportRequired.get(); };
  for (const field of Object.values(fields)) field.onChange(() => { paint(); changed(); });
  fields.eventDate.onChange(() => onEventDate(fields.eventDate.get()));
  paint();
  const sameAddress = button({ label: 'Same as customer address', variant: 'quiet', size: 'sm', onClick: () => { const address = customer.get()?.address; if (address) { fields.venue.set(address); changed(); } } });

  return {
    id: 'event',
    el: h('div', { class: 'form-grid' },
      h('div', { class: 'full' }, customer.el), h('div', { class: 'full' }, fields.eventName.el), fields.eventDate.el, fields.requiredTime.el,
      h('div', { class: 'full' }, fields.venue.el, sameAddress), fields.guestCount.el, h('div', { class: 'align-end' }, fields.transportRequired.el),
      h('div', { class: 'full' }, fields.transportNote.el), h('div', { class: 'full' }, fields.instructions.el)),
    customer: () => customer.get(),
    read: () => ({
      customerId: customer.get()?.id ?? null, eventName: fields.eventName.get().trim(), eventDate: fields.eventDate.get() || null, requiredTime: fields.requiredTime.get() || null,
      guestCount: fields.guestCount.get() || null, venue: fields.venue.get(), transportRequired: fields.transportRequired.get(),
      transportNote: fields.transportRequired.get() ? fields.transportNote.get() : '', instructions: fields.instructions.get(),
    }),
    isComplete: () => true,
    problems: () => ['customerId', 'eventName', 'eventDate', 'guestCount'].map((field) => ({ step: 'event', field, message: fields[field].validate() })).filter((problem) => problem.message),
    locate: (field) => fields[field] ?? NO_FIELD,
    apply() {},
    focus: () => customer.focus(),
  };
}

export function createReviewStep({ initial, changed, goTo, customer, discountLocked = false }) {
  let extras = [];
  const transport = moneyField({ name: 'transportChargeCents', label: 'Transport charge', value: initial.transportChargeCents || null, optional: true, hint: 'Leave empty if transport is not charged.' });
  transport.onChange(changed);
  const discount = createDiscount(initial, changed, discountLocked);

  const extraList = h('div', { class: 'stack stack--tight' });
  function addExtra(source = {}) {
    const extra = {
      description: textField({ name: 'description', label: 'What for', value: source.description ?? '', placeholder: 'For example: extra waiters', required: 'Say what this charge is for.', maxLength: 160 }),
      amount: moneyField({ name: 'amountCents', label: 'Amount', value: source.amountCents ?? null, allowZero: false, required: 'Amount is missing.' }),
    };
    extra.el = h('div', { class: 'extra-line' }, extra.description.el, extra.amount.el, iconButton({ icon: 'x', label: 'Remove this charge', onClick: () => { extras = extras.filter((other) => other !== extra); extra.el.remove(); changed(); add.focus(); } }));
    extra.description.onChange(changed);
    extra.amount.onChange(changed);
    extras.push(extra);
    extraList.append(extra.el);
    return extra;
  }
  const add = button({ label: 'Add extra charge', icon: 'plus', size: 'sm', onClick: () => addExtra().description.focus() });
  for (const extra of initial.extras) addExtra(extra);

  const review = h('div', { class: 'stack' });
  const totals = h('div');
  const isBlank = (extra) => extra.description.get().trim() === '' && extra.amount.get() === null;
  const isCountable = (extra) => extra.description.get().trim() !== '' && extra.amount.get() > 0;
  const editLink = (label, step) => button({ label, variant: 'quiet', size: 'sm', onClick: () => goTo(step) });

  return {
    id: 'review',
    el: h('div', { class: 'stack' }, review, panel({ title: 'Other charges', body: h('div', { class: 'stack' },
      h('div', { class: 'form-grid' }, transport.el), extraList, h('div', null, add)) }),
      panel({ title: 'Discount', body: discount.el }), panel({ title: 'Total', body: totals })),
    read: ({ lenient = false } = {}) => ({
      transportChargeCents: transport.get() ?? 0,
      extras: extras.filter((extra) => (lenient ? isCountable(extra) : !isBlank(extra))).map((extra) => ({ description: extra.description.get().trim(), amountCents: extra.amount.get() })),
      ...discount.read(),
    }),
    isComplete: () => extras.every((extra) => isBlank(extra) || isCountable(extra)),
    problems: () => [
      ...[
        ['transportChargeCents', transport],
        ...extras.flatMap((extra, index) => (isBlank(extra) ? [] : [[`extras.${index}.description`, extra.description], [`extras.${index}.amountCents`, extra.amount]])),
      ].map(([field, control]) => ({ step: 'review', field, message: control.validate() })),
      ...discount.problems(),
    ].filter((problem) => problem.message),
    locate(field) {
      const extra = /^extras\.(\d+)\.(\w+)/.exec(field);
      if (extra) return extras[Number(extra[1])]?.[extra[2] === 'amountCents' ? 'amount' : 'description'] ?? NO_FIELD;
      return { transportChargeCents: transport, ...discount.fields }[field] ?? NO_FIELD;
    },
    apply({ header, menus, rentals, sets = [], pricing }) {
      review.replaceChildren(
        panel({ title: 'Customer and event', actions: [editLink('Change', 'event')], body: definitionList([
          ['Customer', customer() ? `${customer().name}, ${customer().phone}` : ''], ['Event', header.eventName],
          ['Date', header.eventDate ? `${formatDateWithDay(header.eventDate)}${header.requiredTime ? `, needed by ${formatTime(header.requiredTime)}` : ''}` : ''], ['Place', header.venue],
        ]) }),
        panel({ title: 'Food', flush: true, actions: [editLink('Change', 'food')], body: menus.length === 0 ? h('p', { class: 'panel__note' }, 'No food.') : simpleTable({
          label: 'Food', head: ['Plate', 'Plates', 'Plate price', 'Total'], numeric: [1, 2, 3],
          rows: menus.map((menu, index) => [
            h('span', { class: 'cell-stack' }, menu.name, h('small', { class: 'plate-items' }, menu.items.flatMap((item, position) => [position > 0 ? ', ' : '', namePairInline(item), item.portions > 1 ? ` x ${item.portions}` : '']))),
            count(menu.servings), money(pricing.menus[index].platePriceCents), money(pricing.menus[index].revenueCents),
          ]),
        }) }),
        panel({ title: rentals.length > 0 && header.dispatchDate ? `Equipment, ${formatDateRange(header.dispatchDate, header.returnDate)}` : 'Equipment', flush: true, actions: [editLink('Change', 'equipment')],
          body: rentals.length === 0 ? h('p', { class: 'panel__note' }, 'No equipment.') : equipmentTables({ rentals, sets, rentalLineCents: pricing.rentalLineCents, setLineCents: pricing.setLineCents }) }),
      );
      totals.replaceChildren(totalsTable(pricing));
    },
    focus: () => transport.focus(),
  };
}

/** "12.5" to 1250 basis points; null when it is not a percentage from 0.01 to 100 with at most two decimals. */
function readShare(text) {
  const clean = text.trim().replace(/%$/, '').trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(clean)) return null;
  const basisPoints = Math.round(Number(clean) * 100);
  return basisPoints >= 1 && basisPoints <= 10_000 ? basisPoints : null;
}

/**
 * PC-27 (the client, 2026-12-10 and 2026-12-11): an amount in rupees or a percentage taken off the
 * whole price, with a reason. A percentage follows the price while the booking is a draft. It is
 * agreed before confirmation, so a confirmed booking shows it and it stays. The main process
 * works out the amount and checks it too.
 */
function createDiscount(initial, changed, locked) {
  const kept = { discountCents: initial.discountCents ?? 0, discountBp: initial.discountBp ?? null, discountReason: initial.discountReason ?? '' };
  if (locked) {
    const share = kept.discountBp ? `${formatShare(kept.discountBp)}, ` : '';
    const text = kept.discountCents > 0 || kept.discountBp ? `Less ${share}${money(kept.discountCents)} (${kept.discountReason}).` : 'No discount.';
    const note = h('p', { class: 'panel__note', tabindex: '-1' }, `${text} Agreed when the booking was confirmed, so it stays.`);
    const error = h('p', { class: 'line-error', role: 'alert', hidden: true });
    // A problem the main process finds with the agreed discount is shown here (P9-R4).
    const shown = {
      setError(message) { error.textContent = message ?? ''; error.hidden = !message; },
      focus() { note.focus(); },
    };
    return { el: h('div', { class: 'stack stack--tight' }, note, error), read: () => kept, problems: () => [], fields: { discountCents: shown, discountBp: shown, discountReason: shown } };
  }
  const mode = segmentedField({
    name: 'discountMode', label: 'Discount as', value: kept.discountBp ? 'percent' : 'amount',
    options: [{ value: 'amount', label: 'Amount' }, { value: 'percent', label: 'Percentage' }],
  });
  const amount = moneyField({ name: 'discountCents', label: 'Discount amount', value: kept.discountBp ? null : kept.discountCents || null, optional: true, hint: 'Taken off the total. Leave empty for no discount.' });
  const percent = textField({
    name: 'discountBp', label: 'Discount percentage', value: kept.discountBp ? String(kept.discountBp / 100) : '', optional: true, inputMode: 'decimal', maxLength: 7,
    placeholder: 'For example 10 or 12.5', hint: 'Taken off the total, and follows it until the booking is confirmed. Leave empty for no discount.',
    validate: (text) => (text.trim() === '' || readShare(text) !== null ? null : 'Enter a percentage from 0.01 to 100, for example 10 or 12.5.'),
  });
  const reason = textField({ name: 'discountReason', label: 'Reason for the discount', value: kept.discountReason, placeholder: 'For example: regular customer', maxLength: 400 });
  const byPercent = () => mode.get() === 'percent';
  const share = () => readShare(percent.get());
  const given = () => (byPercent() ? percent.get().trim() !== '' : (amount.get() ?? 0) > 0);
  const paint = () => {
    amount.el.hidden = byPercent();
    percent.el.hidden = !byPercent();
    reason.el.hidden = !given();
  };
  mode.onChange(() => { paint(); changed(); });
  amount.onChange(() => { paint(); changed(); });
  percent.onChange(() => { paint(); changed(); });
  reason.onChange(changed);
  paint();
  return {
    el: h('div', { class: 'stack' }, mode.el, h('div', { class: 'form-grid' }, amount.el, percent.el, reason.el)),
    // The amount for a percentage comes back from the main process with the total.
    read: () => (byPercent()
      ? { discountCents: 0, discountBp: share(), discountReason: share() ? reason.get().trim() : '' }
      : { discountCents: amount.get() ?? 0, discountBp: null, discountReason: given() ? reason.get().trim() : '' }),
    problems: () => [
      { step: 'review', field: byPercent() ? 'discountBp' : 'discountCents', message: byPercent() ? percent.validate() : amount.validate() },
      { step: 'review', field: 'discountReason', message: given() && reason.get().trim() === '' ? 'Say why the discount is given.' : null },
    ],
    fields: { discountCents: { setError: (message) => (byPercent() ? percent : amount).setError(message), focus: () => (byPercent() ? percent : amount).focus() }, discountBp: percent, discountReason: reason },
  };
}

/** The same lines in the review and in the summary. Every figure comes from the main process. */
export function totalsTable(pricing) {
  const line = (label, cents, shown = cents > 0) => (shown ? [h('dt', null, label), h('dd', { class: 'num' }, money(cents))] : []);
  return h('dl', { class: 'totals' },
    line('Food', pricing.cateringTotalCents), line('Equipment', pricing.rentalTotalCents), line('Transport', pricing.transportChargeCents), line('Extra charges', pricing.extrasTotalCents),
    pricing.discountCents > 0 ? [h('dt', null, pricing.discountBp ? `Discount ${formatShare(pricing.discountBp)}` : 'Discount'), h('dd', { class: 'num' }, `Less ${money(pricing.discountCents)}`)] : [],
    h('dt', { class: 'totals__sum' }, 'Total'), h('dd', { class: 'num totals__sum' }, money(pricing.contractTotalCents)));
}

/** "3 plate types, 200 plates" and "6 items, 410 units". */
/**
 * ADR 0011: sets first, each one priced line with its contents, then the items booked singly.
 * An item that comes only from sets is listed in its set, not again on its own.
 */
export function equipmentTables({ rentals, sets, rentalLineCents, setLineCents }) {
  const single = rentals.map((line, index) => ({ line, cents: rentalLineCents[index] })).filter(({ line }) => line.quantity > (line.setQty ?? 0));
  return [
    sets.length > 0 ? simpleTable({
      label: 'Equipment sets', head: ['Set', 'Sets', 'Price per set', 'Total'], numeric: [1, 2, 3],
      rows: sets.map((set, index) => [
        h('span', { class: 'cell-stack' }, namePairInline(set), h('small', { class: 'plate-items' }, set.items.map((item) => `${count(item.quantity)} ${displayName(item)}`).join(', '))),
        count(set.quantity), money(set.unitPriceCents), money(setLineCents[index]),
      ]),
    }) : null,
    single.length > 0 ? simpleTable({
      label: 'Equipment', head: ['Item', 'Quantity', 'Price per event', 'Total'], numeric: [1, 2, 3],
      rows: single.map(({ line, cents }) => [namePairInline(line), count(line.quantity - (line.setQty ?? 0)), money(line.unitPriceCents), money(cents)]),
    }) : null,
  ];
}

export const contentText = {
  food: (menus) => (menus.length === 0 ? 'No food' : `${pluralize(menus.length, 'plate type')}, ${pluralize(menus.reduce((total, menu) => total + menu.servings, 0), 'plate')}`),
  equipment: (rentals) => (rentals.length === 0 ? 'No equipment' : `${pluralize(rentals.length, 'item')}, ${pluralize(rentals.reduce((total, line) => total + line.quantity, 0), 'unit')}`),
};
