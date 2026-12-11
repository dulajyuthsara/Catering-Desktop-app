import { LIMITS } from '../../shared/constants.js';
import {
  businessDate, clockTime, id, nothing, optionalLine, optionalText, paging, quantity, quantityOrZero, reason, requestId,
  search, strict, z,
} from './fields.js';

const trip = {
  requestId,
  bookingId: id,
  tripDate: businessDate,
  tripTime: clockTime.nullable(),
  responsiblePerson: optionalLine(LIMITS.shortText),
  vehicle: optionalLine(LIMITS.shortText),
  notes: optionalText(LIMITS.notes),
};

const someUnits = (schema) => schema.refine(
  ({ goodQty, damagedQty }) => goodQty + damagedQty > 0, { path: ['goodQty'], message: 'Enter 1 or more' },
);
const condition = { goodQty: quantityOrZero, damagedQty: quantityOrZero };

export function registerRentals({ define }, { rentals }) {
  define('rentals:dispatchBoard', strict({ ...paging, search, view: z.enum(['today', 'week', 'all']).default('all') }),
    (input) => rentals.dispatchBoard(input));
  define('rentals:returnBoard', strict({ ...paging, search, view: z.enum(['today', 'overdue', 'week', 'all']).default('all') }),
    (input) => rentals.returnBoard(input));
  define('rentals:counts', nothing, () => rentals.counts());
  define('rentals:worksheet', strict({ bookingId: id }), (input) => rentals.worksheet(input));

  define('rentals:recordDispatch', strict({
    ...trip,
    lines: z.array(strict({ lineId: id, quantity })).min(1, 'Enter a quantity for at least one item').max(LIMITS.lines),
  }), (input) => rentals.recordDispatch(input));
  define('rentals:recordReturn', strict({
    ...trip,
    isFinalCollection: z.boolean(),
    deadlineOn: businessDate.nullable(),
    lines: z.array(someUnits(strict({ lineId: id, ...condition }))).max(LIMITS.lines),
  }), (input) => rentals.recordReturn(input));
  define('rentals:returnMissing', someUnits(strict({
    requestId, lossId: id, ...condition, tripDate: businessDate, notes: optionalText(LIMITS.notes),
  })), (input) => rentals.returnMissing(input));

  // A correction sends what the trip should have said, zero included.
  define('rentals:correctDispatch', strict({
    requestId, tripId: id, reason: reason('Say what was wrong'),
    lines: z.array(strict({ lineId: id, quantity: quantityOrZero })).min(1).max(LIMITS.lines),
  }), (input) => rentals.correctDispatch(input));
  define('rentals:correctReturn', strict({
    requestId, tripId: id, reason: reason('Say what was wrong'),
    lines: z.array(strict({ lineId: id, ...condition })).min(1).max(LIMITS.lines),
  }), (input) => rentals.correctReturn(input));

  define('rentals:losses', strict({
    ...paging, search, view: z.enum(['missing', 'open', 'settled', 'all']).default('all'), itemId: id.optional(),
  }), (input) => rentals.losses(input));
  define('rentals:confirmLost', strict({
    requestId, bookingId: id, lineId: id, missingId: id.nullable(), quantity,
    decision: z.enum(['charge', 'waive', 'later']), reason: reason('Say what happened'),
  }), (input) => rentals.confirmLost(input));
  define('rentals:chargeQuote', strict({ lossId: id, quantity: quantity.nullable() }), (input) => rentals.chargeQuote(input));
  define('rentals:chargeLoss', strict({ requestId, lossId: id }), (input) => rentals.chargeLoss(input));
  define('rentals:waiveLoss', strict({ lossId: id, reason: reason('Say why it is not charged') }), (input) => rentals.waiveLoss(input));
  define('rentals:resolveDamage', strict({
    requestId, lossId: id, action: z.enum(['repair', 'write_off']), quantity, reason: reason(),
  }), (input) => rentals.resolveDamage(input));
  define('rentals:recoverLoss', someUnits(strict({ requestId, lossId: id, ...condition, reason: reason('Say how it was found') })),
    (input) => rentals.recoverLoss(input));
}
