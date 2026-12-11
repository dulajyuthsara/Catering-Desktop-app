import { LIMITS, STATUS_LABELS } from '../../shared/constants.js';
import {
  businessDate, byId, clockTime, id, line, money, nothing, optionalLine, optionalText, paging, paymentMethod,
  positiveMoney, quantity, reason, requestId, search, strict, version, z,
} from './fields.js';

const statusFilter = (kind) => z.enum(Object.keys(STATUS_LABELS[kind])).optional();

/**
 * The editor sends the whole booking each time. Anything a draft may leave open is
 * nullable or may be empty, and the service says what is still missing.
 */
const content = {
  customerId: id.nullable(),
  eventName: optionalLine(LIMITS.name),
  eventDate: businessDate.nullable(),
  requiredTime: clockTime.nullable(),
  venue: optionalText(LIMITS.address),
  guestCount: quantity.nullable(),
  transportRequired: z.boolean(),
  transportNote: optionalText(LIMITS.reason),
  instructions: optionalText(LIMITS.notes),
  cateringInstructions: optionalText(LIMITS.notes),
  rentalStart: businessDate.nullable(),
  rentalEnd: businessDate.nullable(),
  // Null means the same days as the agreed period.
  dispatchDate: businessDate.nullable(),
  returnDate: businessDate.nullable(),
  // A null price means the price already on the booking, or the catalogue price for a new line.
  rentals: z.array(strict({ itemId: id, quantity, unitPriceCents: money.nullable() })).max(LIMITS.lines, 'Too many lines'),
  // ADR 0011: equipment sets. A null price means the agreed price, or the set's price for a new set.
  sets: z.array(strict({ setId: id, quantity, unitPriceCents: money.nullable() })).max(LIMITS.lines, 'Too many sets'),
  // A null plate price means the sum of its items (PC-07).
  menus: z.array(strict({
    name: line('Enter a name for this plate', LIMITS.name),
    servings: quantity,
    agreedPriceCents: money.nullable(),
    notes: optionalText(LIMITS.reason),
    items: z.array(strict({ menuItemId: id, portions: z.int('Use whole numbers').min(1, 'Enter 1 or more').max(100, 'Enter 100 or fewer') }))
      .max(LIMITS.lines, 'Too many food items'),
  })).max(50, 'Too many plates'),
  extras: z.array(strict({ description: line('Describe this charge', LIMITS.name), amountCents: positiveMoney })).max(50, 'Too many charges'),
  transportChargeCents: money,
  // PC-27: an amount off the whole price, 0 for none. The service asks for a reason when it is above 0.
  discountCents: money,
  // PC-27 (2026-12-11): or a percentage in basis points, 1000 = 10%. The service works out the amount.
  discountBp: z.int('Enter a percentage').min(1, 'Enter a percentage above 0').max(10_000, 'Enter 100% or less').nullable().default(null),
  discountReason: optionalLine(LIMITS.reason),
};

/** I-06: a reason, and the shortage figures staff saw when they accepted it. */
const override = strict({
  reason: reason('Say why you are confirming with a shortage'),
  seen: z.array(strict({ itemId: id, shortQty: quantity })).min(1).max(LIMITS.lines),
}).nullable().default(null);

const saved = { id, version };

export function registerBookings({ define }, { bookings }) {
  define('bookings:list', strict({
    ...paging, search,
    view: z.enum(['all', 'drafts', 'confirmed', 'upcoming', 'out', 'owes', 'ready']).default('all'),
    status: statusFilter('booking'), rental: statusFilter('rental'), payment: statusFilter('payment'), invoice: statusFilter('invoice'),
    eventFrom: businessDate.optional(), eventTo: businessDate.optional(),
    customerId: id.optional(), shortage: z.boolean().default(false),
  }), (input) => bookings.list(input));
  define('bookings:counts', nothing, () => bookings.counts());
  define('bookings:get', byId, ({ id: bookingId }) => bookings.get(bookingId));
  define('bookings:quote', strict({ id: id.optional(), ...content }), (input) => bookings.quote(input));
  define('bookings:saveDraft', strict({ requestId, ...content }), (input) => bookings.saveDraft(input));
  define('bookings:updateDraft', strict({ ...saved, ...content }), (input) => bookings.updateDraft(input));
  define('bookings:refreshPrices', strict(saved), (input) => bookings.refreshPrices(input));
  define('bookings:confirm', strict({ ...saved, override }), (input) => bookings.confirm(input));
  define('bookings:amend', strict({ ...saved, override, ...content }), (input) => bookings.amend(input));
  define('bookings:setPreparation', strict({
    ...saved, stage: z.enum(['pending', 'ingredients_ordered', 'cooking_started', 'served']), reason: optionalLine(LIMITS.reason).default(''),
  }), (input) => bookings.setPreparation(input));
  define('bookings:cancel', strict({
    requestId, ...saved, reason: reason('Say why the booking is cancelled'),
    chargeCents: money.default(0),
    refund: strict({
      amountCents: positiveMoney, method: paymentMethod, entryDate: businessDate, reference: optionalLine(LIMITS.shortText),
    }).nullable().default(null),
    notes: optionalText(LIMITS.notes).default(''),
  }), (input) => bookings.cancel(input));
  define('bookings:complete', strict(saved), (input) => bookings.complete(input));
  define('bookings:reopen', strict({ ...saved, reason: reason('Say why the booking is opened again') }), (input) => bookings.reopen(input));
  define('bookings:calendar', strict({ from: businessDate, to: businessDate }), (input) => bookings.calendar(input));
}
