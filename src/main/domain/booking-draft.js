import { formatDate, formatDateRange, formatTime, inclusiveDays } from '../../shared/dates.js';
import { formatMoney, formatShare } from '../../shared/money.js';
import { displayName } from '../../shared/text.js';
import { validationError } from './errors.js';
import { priceBooking } from './pricing.js';

/**
 * Turns what staff typed into a complete booking: copied names and prices, totals, and
 * a list of what is still wrong. Pure, so the live summary in the editor and the real
 * save always reach the same answer.
 *
 * F-05: an item that is already on the booking keeps the name, price and cost copied
 * when it was added. Only new items take the current catalogue values.
 *
 * Each problem has the editor step, the field and a message. `blocks: 'save'` stops any
 * save. `blocks: 'confirm'` stops only confirmation, so a draft may be incomplete.
 */
export function assembleBooking(input, facts) {
  const { confirmed, customer, previousCustomerId, items, menuItems, equipmentSets = new Map(), storedDiscount, today } = facts;
  const stored = { sets: [], ...facts.stored };
  const problems = [];
  const add = (step, field, message, blocks = 'save', about = null) => problems.push({ step, field, message, blocks, about });

  const header = assembleHeader(input);
  const inputSets = input.sets ?? [];
  checkEvent(input, { customer, previousCustomerId }, add);
  checkPeriod(header, input.rentals.length > 0 || inputSets.length > 0, add);
  const sets = assembleSets(inputSets, { stored, confirmed, equipmentSets }, add);
  const rentals = assembleRentals(input.rentals, sets, { stored, confirmed, items }, add);
  const menus = assembleMenus(input.menus, { stored, menuItems }, add);
  if (rentals.length === 0 && menus.length === 0) {
    add('food', 'lines', 'Add at least one food or equipment line', 'confirm');
  }

  // PC-27: a percentage follows the price until confirmation. Then the amount it gave stays.
  const fixedDiscount = Boolean(confirmed && storedDiscount);
  const pricing = price({ menus, rentals, sets, extras: input.extras, header, discountBp: fixedDiscount ? null : header.discountBp });
  header.discountCents = pricing.discountCents;
  menus.forEach((menu, index) => {
    menu.calculatedPriceCents = pricing.menus[index].calculatedPriceCents;
    menu.agreedPriceCents = pricing.menus[index].platePriceCents;
  });
  checkAgreedPlates(menus, { stored, confirmed }, pricing, add);
  checkDiscount(header, pricing, { confirmed, storedDiscount }, add);

  return { header, rentals, sets, menus, extras: input.extras, pricing, problems, warnings: warningsFor(header, rentals, today) };
}

function assembleHeader(input) {
  const discountBp = input.discountBp ?? null;
  const discountCents = input.discountCents ?? 0;
  const start = input.rentalStart ?? null;
  const end = input.rentalEnd ?? null;
  return {
    customerId: input.customerId,
    eventName: input.eventName,
    eventDate: input.eventDate,
    requiredTime: input.requiredTime,
    venue: input.venue,
    guestCount: input.guestCount,
    transportRequired: input.transportRequired,
    transportNote: input.transportNote,
    instructions: input.instructions,
    cateringInstructions: input.cateringInstructions,
    rentalStart: start,
    rentalEnd: end,
    // Equipment leaves and returns on the agreed days unless staff say otherwise.
    dispatchDate: start && end ? input.dispatchDate ?? start : null,
    returnDate: start && end ? input.returnDate ?? end : null,
    transportChargeCents: input.transportChargeCents,
    discountCents,
    discountBp,
    // A reason belongs to a discount. Without one it is not kept.
    discountReason: discountCents > 0 || discountBp ? input.discountReason ?? '' : '',
  };
}

/**
 * PC-27 (the client asked for it on 2026-12-10): a discount is an amount taken off the whole
 * price, with a reason. It is agreed with the price, so after confirmation it stays like every
 * other agreed price (F-05). The client answered on 2026-12-11: no price reduction after that.
 */
function checkDiscount(header, pricing, { confirmed, storedDiscount }, add) {
  if (confirmed && storedDiscount
    && (header.discountCents !== storedDiscount.cents || header.discountReason !== storedDiscount.reason
      || header.discountBp !== (storedDiscount.bp ?? null))) {
    add('review', 'discountCents', 'The discount agreed at confirmation stays');
    return;
  }
  if (header.discountCents === 0 && !header.discountBp) return;
  if (header.discountCents > pricing.subtotalCents) {
    // A confirmed booking cannot change its discount, so say what staff can do instead.
    add('review', 'discountCents', confirmed
      ? `With the agreed discount of ${formatMoney(header.discountCents)}, the price cannot go below ${formatMoney(header.discountCents)}. Keep more items or plates, or cancel the booking and make a new one`
      : `The discount is larger than the price of ${formatMoney(pricing.subtotalCents)}`);
  }
  if (header.discountReason === '') add('review', 'discountReason', 'Say why the discount is given');
}

function checkEvent(input, { customer, previousCustomerId }, add) {
  if (!customer) add('event', 'customerId', 'Choose a customer');
  else if (customer.archivedAt && customer.id !== previousCustomerId) {
    add('event', 'customerId', 'This customer is archived. Restore the record first');
  }
  if (input.eventName === '') add('event', 'eventName', 'Enter the event name or type');
  if (!input.eventDate) add('event', 'eventDate', 'Choose the event date');
  if (!input.requiredTime) add('event', 'requiredTime', 'Enter the time everything is needed', 'confirm');
}

/** Equipment is away from dispatch to return. What comes back on a day may go out that day (PC-20). */
function checkPeriod({ rentalStart, rentalEnd, dispatchDate, returnDate }, hasRentals, add) {
  const period = (field, message, blocks = 'save') => add('equipment', field, message, blocks, 'period');
  if (!rentalStart && !rentalEnd) {
    if (hasRentals) period('rentalStart', 'Choose the days the equipment is needed', 'confirm');
    return;
  }
  if (!rentalStart) return period('rentalStart', 'Choose the first day');
  if (!rentalEnd) return period('rentalEnd', 'Choose the last day');
  if (rentalEnd < rentalStart) return period('rentalEnd', 'The last day is before the first day. Change one of them');
  if (dispatchDate > rentalStart) period('dispatchDate', 'Equipment must go out on or before the first day');
  if (returnDate < rentalEnd) period('returnDate', 'Equipment comes back on or after the last day');
}

/**
 * ADR 0011: a set line, with its own agreed price and the contents copied when it was added
 * (F-05). A set already on the booking keeps its copy; a new one takes the catalogue's.
 */
function assembleSets(lines, { stored, confirmed, equipmentSets }, add) {
  const storedBySet = new Map(stored.sets.map((set) => [set.setId, set]));
  const seen = new Set();
  return lines.map((line, index) => {
    const field = (name) => `sets.${index}.${name}`;
    const set = equipmentSets.get(line.setId);
    const existing = storedBySet.get(line.setId) ?? null;
    if (seen.has(line.setId)) add('equipment', field('setId'), 'This set is on the booking twice. Change the number of sets instead');
    seen.add(line.setId);
    if (!existing && set.archivedAt) add('equipment', field('setId'), 'This set is archived and cannot be added');
    const contents = existing ? existing.items : set.items;
    if (contents.length === 0) add('equipment', field('setId'), 'This set has no items. Add items to it under Equipment sets');
    const agreed = existing && !existing.forgetPrices ? existing : { unitPriceCents: set.priceCents, cataloguePriceCents: set.priceCents };
    const unitPriceCents = line.unitPriceCents ?? agreed.unitPriceCents;
    if (confirmed && existing && unitPriceCents !== existing.unitPriceCents) add('equipment', field('unitPriceCents'), AGREED_STAYS);
    return {
      id: existing?.id ?? null, setId: line.setId, nameEn: (existing ?? set).nameEn, nameSi: (existing ?? set).nameSi,
      quantity: line.quantity, unitPriceCents, cataloguePriceCents: agreed.cataloguePriceCents,
      items: contents.map(({ itemId, itemCode, nameEn, nameSi, quantity }) => ({ itemId, itemCode, nameEn, nameSi, quantity })),
    };
  });
}

/**
 * One line per item. `quantity` is every unit the booking needs, so stock, trips and losses
 * stay per item; `setQty` of them come from sets and are priced on the set line (ADR 0011).
 */
function assembleRentals(lines, sets, { stored, confirmed, items }, add) {
  const storedByItem = new Map(stored.rentals.map((line) => [line.itemId, line]));
  const fromSets = new Map();
  sets.forEach((set, setIndex) => {
    for (const { itemId, quantity } of set.items) {
      const entry = fromSets.get(itemId) ?? { units: 0, setIndex };
      entry.units += set.quantity * quantity;
      fromSets.set(itemId, entry);
    }
  });
  const seen = new Set();
  const build = (itemId, singly, typedPriceCents, field, inSetOnly) => {
    const item = items.get(itemId);
    const existing = storedByItem.get(itemId) ?? null;
    const setQty = fromSets.get(itemId)?.units ?? 0;
    const quantity = singly + setQty;
    if (!existing && item.archivedAt) {
      add('equipment', field('itemId'), inSetOnly
        ? `${displayName(item)} in this set is archived and cannot be added. Take it out of the set first`
        : 'This item is archived and cannot be added');
    }
    const dispatchedQty = existing?.dispatchedQty ?? 0;
    if (quantity < dispatchedQty) {
      add('equipment', field('quantity'), inSetOnly
        ? `${dispatchedQty} ${displayName(item)} were already sent out, so fewer sets cannot be booked`
        : `${dispatchedQty} were already sent out, so the quantity cannot be lower`);
    }
    // A line whose units all came from sets has a copied price that charged nothing and that nobody
    // agreed. Units now booked singly on it take the current price, as on a new line (ADR 0011).
    const priceWasAgreed = existing !== null && existing.quantity - (existing.setQty ?? 0) > 0;
    const freshPrice = existing !== null && !priceWasAgreed && singly > 0;
    const catalogue = {
      itemCode: item.code, nameEn: item.nameEn, nameSi: item.nameSi, unitPriceCents: item.rentalPriceCents,
      cataloguePriceCents: item.rentalPriceCents, replacementPriceCents: item.replacementPriceCents,
    };
    const copy = existing && !existing.forgetPrices
      ? (freshPrice ? { ...existing, unitPriceCents: item.rentalPriceCents, cataloguePriceCents: item.rentalPriceCents } : existing)
      : catalogue;
    const unitPriceCents = typedPriceCents ?? copy.unitPriceCents;
    if (confirmed && priceWasAgreed && unitPriceCents !== existing.unitPriceCents) add('equipment', field('unitPriceCents'), AGREED_STAYS);
    return {
      id: existing?.id ?? null, itemId, itemCode: copy.itemCode, nameEn: copy.nameEn, nameSi: copy.nameSi,
      quantity, setQty, unitPriceCents, cataloguePriceCents: copy.cataloguePriceCents,
      replacementPriceCents: copy.replacementPriceCents, dispatchedQty, outQty: existing?.outQty ?? 0,
    };
  };

  const rentals = lines.map((line, index) => {
    const field = (name) => `rentals.${index}.${name}`;
    if (seen.has(line.itemId)) add('equipment', field('itemId'), 'This item is on the booking twice. Use one line');
    seen.add(line.itemId);
    return build(line.itemId, line.quantity, line.unitPriceCents, field, false);
  });
  // Items that come only from sets. Their problems point at the first set that brings them.
  for (const [itemId, { setIndex }] of fromSets) {
    if (seen.has(itemId)) continue;
    seen.add(itemId);
    rentals.push(build(itemId, 0, null, (name) => `sets.${setIndex}.${name === 'itemId' ? 'setId' : 'quantity'}`, true));
  }
  for (const line of stored.rentals) {
    if (line.dispatchedQty > 0 && !seen.has(line.itemId)) {
      add('equipment', 'rentals', `${displayName(line)} cannot be removed, because ${line.dispatchedQty} were already sent out`);
    }
  }
  return rentals;
}

/** F-05, PC-27: after confirmation the agreed prices stay. There is no price reduction (the client, 2026-12-11). */
const AGREED_STAYS = 'The agreed price stays after confirmation. To charge more, add an extra charge';
const foodOf = (items) => items.map((item) => `${item.menuItemId}x${item.portions}`).sort().join(',');

/**
 * F-05: after confirmation a plate keeps the price agreed for it while its food stays the same,
 * as an equipment line keeps its price. The number of plates may change. Different food on the
 * plate is a new agreement, so its price may be agreed again. Plates are matched by their food,
 * not by their place, so moving or removing one never opens the price of another.
 */
function checkAgreedPlates(menus, { stored, confirmed }, pricing, add) {
  if (!confirmed) return;
  const unused = stored.menus.map((menu) => ({ food: foodOf(menu.items), price: menu.agreedPriceCents }));
  const take = (matches) => {
    const index = unused.findIndex(matches);
    return index >= 0 && unused.splice(index, 1).length === 1;
  };
  const plates = menus.map((menu, index) => ({ menu, index, food: foodOf(menu.items), price: pricing.menus[index].platePriceCents }));
  // Unchanged plates first, so that two plates with the same food keep their own prices.
  const changed = plates.filter((plate) => !take((before) => before.food === plate.food && before.price === plate.price));
  for (const plate of changed) {
    if (!take((before) => before.food === plate.food)) continue;
    add('food', `menus.${plate.index}.${plate.menu.requestedPriceCents === null ? 'useAgreed' : 'agreedPriceCents'}`, AGREED_STAYS);
  }
}

function assembleMenus(menus, { stored, menuItems }, add) {
  const copies = new Map(stored.menus.flatMap((menu) => menu.items).map((item) => [item.menuItemId, item]));
  return menus.map((menu, menuIndex) => {
    const seen = new Set();
    if (menu.items.length === 0) add('food', `menus.${menuIndex}.items`, 'Add at least one food item to this plate', 'confirm');
    return {
      name: menu.name,
      servings: menu.servings,
      requestedPriceCents: menu.agreedPriceCents,
      notes: menu.notes,
      items: menu.items.map((line, index) => {
        const item = menuItems.get(line.menuItemId);
        const copy = copies.get(line.menuItemId) ?? null;
        const field = `menus.${menuIndex}.items.${index}.menuItemId`;
        if (seen.has(line.menuItemId)) add('food', field, 'This food is on the plate twice. Change the portions instead');
        seen.add(line.menuItemId);
        if (!copy && item.archivedAt) add('food', field, 'This food item is archived and cannot be added');
        return {
          menuItemId: line.menuItemId, portions: line.portions,
          nameEn: (copy ?? item).nameEn, nameSi: (copy ?? item).nameSi,
          unitPriceCents: copy ? copy.unitPriceCents : item.sellingPriceCents,
          unitCostCents: copy ? copy.unitCostCents : item.costCents,
        };
      }),
    };
  });
}

function price({ menus, rentals, sets, extras, header, discountBp }) {
  try {
    return priceBooking({
      menus: menus.map((menu) => ({ servings: menu.servings, agreedPriceCents: menu.requestedPriceCents, items: menu.items })),
      rentals, sets, extras, transportChargeCents: header.transportChargeCents, discountCents: header.discountCents, discountBp,
    });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw validationError('The total is too large. Check the quantities and prices.');
  }
}

/** Things worth a second look that are allowed. */
function warningsFor({ eventDate, rentalStart, rentalEnd, dispatchDate, returnDate }, rentals, today) {
  const warnings = [];
  if (eventDate && eventDate < today) warnings.push({ step: 'event', message: 'The event date has already passed.' });
  if (rentals.length > 0 && rentalStart && rentalEnd && rentalStart <= rentalEnd) {
    if (eventDate && (eventDate < rentalStart || eventDate > rentalEnd)) {
      warnings.push({ step: 'equipment', message: 'The equipment days do not include the event date.' });
    }
    if (inclusiveDays(dispatchDate, returnDate) > 31) {
      warnings.push({ step: 'equipment', message: `The equipment is away for ${inclusiveDays(dispatchDate, returnDate)} days. Check the dates.` });
    }
  }
  return warnings;
}

/** A stored booking in the shape the editor sends. */
export function toInput(booking, { rentals, menus, extras, sets = [] }) {
  return {
    customerId: booking.customerId, eventName: booking.eventName, eventDate: booking.eventDate,
    requiredTime: booking.requiredTime, venue: booking.venue, guestCount: booking.guestCount,
    transportRequired: booking.transportRequired, transportNote: booking.transportNote, instructions: booking.instructions,
    cateringInstructions: booking.cateringInstructions, rentalStart: booking.rentalStart, rentalEnd: booking.rentalEnd,
    dispatchDate: booking.dispatchDate, returnDate: booking.returnDate,
    transportChargeCents: booking.transportChargeCents,
    discountCents: booking.discountCents, discountBp: booking.discountBp ?? null, discountReason: booking.discountReason,
    // Only the units booked singly: the rest come back with their sets (ADR 0011).
    rentals: rentals.filter((line) => line.quantity - (line.setQty ?? 0) > 0)
      .map(({ itemId, quantity, setQty = 0, unitPriceCents }) => ({ itemId, quantity: quantity - setQty, unitPriceCents })),
    sets: sets.map(({ setId, quantity, unitPriceCents }) => ({ setId, quantity, unitPriceCents })),
    menus: menus.map((menu) => ({
      name: menu.name, servings: menu.servings, notes: menu.notes,
      agreedPriceCents: menu.agreedPriceCents === menu.calculatedPriceCents ? null : menu.agreedPriceCents,
      items: menu.items.map(({ menuItemId, portions }) => ({ menuItemId, portions })),
    })),
    extras: extras.map(({ description, amountCents }) => ({ description, amountCents })),
  };
}

const orNone = (text) => text || 'none';
const period = ({ rentalStart, rentalEnd }) => formatDateRange(rentalStart, rentalEnd);
const plates = (menus) => menus.map((menu) => `${menu.servings} x ${menu.name}`).join(', ');
const extrasText = (extras) => extras.map((extra) => `${extra.description} ${formatMoney(extra.amountCents)}`).join(', ');

/** `billed`: the detail is printed on the invoice, so an issued one no longer matches. */
const HEADER_CHANGES = [
  ['Customer', (b) => b.customerId, true, () => 'changed'],
  ['Event', (b) => b.eventName, true],
  ['Event date', (b) => formatDate(b.eventDate), true],
  ['Time', (b) => formatTime(b.requiredTime), false],
  ['Place', (b) => b.venue, true],
  ['Guests', (b) => b.guestCount ?? '', false],
  ['Equipment days', period, true],
  ['Goes out', (b) => formatDate(b.dispatchDate), false],
  ['Comes back', (b) => formatDate(b.returnDate), false],
  ['Transport note', (b) => b.transportNote, false],
  ['Instructions', (b) => b.instructions, false, () => 'changed'],
  ['Food instructions', (b) => b.cateringInstructions, false, () => 'changed'],
  ['Transport charge', (b) => formatMoney(b.transportChargeCents), true],
  ['Discount', (b) => (b.discountBp ? `${formatShare(b.discountBp)}, ${formatMoney(b.discountCents)}` : formatMoney(b.discountCents)), true],
  ['Discount reason', (b) => b.discountReason, true],
];

/** What an edit changed, in words for the history and the activity log. */
export function describeChanges(booking, stored, draft) {
  const changes = [];
  const compare = (label, before, after, billed, describe = null) => {
    if (before === after) return;
    changes.push({ billed, text: describe ? `${label} ${describe()}` : `${label}: ${orNone(before)} → ${orNone(after)}` });
  };
  for (const [label, read, billed, describe] of HEADER_CHANGES) compare(label, read(booking), read(draft.header), billed, describe);

  // Units booked singly. Units in sets are told by the set lines below (ADR 0011).
  const singly = (line) => line.quantity - (line.setQty ?? 0);
  const before = new Map(stored.rentals.filter((line) => singly(line) > 0).map((line) => [line.itemId, line]));
  for (const line of draft.rentals.filter((each) => singly(each) > 0)) {
    const old = before.get(line.itemId);
    before.delete(line.itemId);
    if (!old) changes.push({ billed: true, text: `${displayName(line)}: added ${singly(line)}` });
    else {
      compare(displayName(line), String(singly(old)), String(singly(line)), true);
      compare(`${displayName(line)} price`, formatMoney(old.unitPriceCents), formatMoney(line.unitPriceCents), true);
    }
  }
  for (const line of before.values()) changes.push({ billed: true, text: `${displayName(line)}: removed ${singly(line)}` });

  const setsBefore = new Map((stored.sets ?? []).map((set) => [set.setId, set]));
  for (const set of draft.sets ?? []) {
    const old = setsBefore.get(set.setId);
    setsBefore.delete(set.setId);
    if (!old) changes.push({ billed: true, text: `${displayName(set)}: added ${set.quantity} ${set.quantity === 1 ? 'set' : 'sets'}` });
    else {
      compare(`${displayName(set)} sets`, String(old.quantity), String(set.quantity), true);
      compare(`${displayName(set)} price`, formatMoney(old.unitPriceCents), formatMoney(set.unitPriceCents), true);
    }
  }
  for (const set of setsBefore.values()) changes.push({ billed: true, text: `${displayName(set)}: removed ${set.quantity} ${set.quantity === 1 ? 'set' : 'sets'}` });

  const content = (menus) => JSON.stringify(menus.map((menu) => [
    menu.name, menu.servings, menu.agreedPriceCents, menu.notes, menu.items.map((item) => [item.menuItemId, item.portions]),
  ]));
  if (content(stored.menus) !== content(draft.menus)) {
    const [old, now] = [plates(stored.menus), plates(draft.menus)];
    changes.push({ billed: true, text: old === now ? `Food: changed ${now}` : `Food: ${orNone(old)} → ${orNone(now)}` });
  }
  compare('Extra charges', extrasText(stored.extras), extrasText(draft.extras), true);
  return changes;
}
