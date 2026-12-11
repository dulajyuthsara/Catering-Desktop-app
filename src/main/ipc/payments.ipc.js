import { LIMITS } from '../../shared/constants.js';
import {
  businessDate, id, optionalLine, optionalText, paging, paymentMethod, positiveMoney, reason, requestId, search, strict, z,
} from './fields.js';

const entry = {
  requestId, bookingId: id, amountCents: positiveMoney, entryDate: businessDate, method: paymentMethod,
  reference: optionalLine(LIMITS.shortText),
  notes: optionalText(LIMITS.notes),
};

/** Q22: a cheque is recorded with its number and bank, so a returned one can be found. */
const withCheque = (schema) => schema
  .refine((value) => value.method !== 'cheque' || value.chequeNumber !== '',
    { path: ['chequeNumber'], message: 'Enter the number written on the cheque' })
  .refine((value) => value.method !== 'cheque' || value.chequeBank !== '',
    { path: ['chequeBank'], message: 'Enter the bank of the cheque' });

export function registerPayments({ define }, { payments }) {
  define('payments:list', strict({
    ...paging, search,
    from: businessDate.optional(), to: businessDate.optional(), method: paymentMethod.optional(),
    type: z.enum(['all', 'payments', 'refunds', 'reversals']).default('all'),
    customerId: id.optional(), bookingId: id.optional(),
  }), (input) => payments.list(input));
  define('payments:record', withCheque(strict({
    ...entry, chequeNumber: optionalLine(40), chequeBank: optionalLine(LIMITS.shortText),
    keepExtra: z.boolean().default(false),
  })), (input) => payments.record(input));
  define('payments:refund', strict({ ...entry, reason: reason('Say why the money is returned') }),
    (input) => payments.refund(input));
  define('payments:creditCharge', strict({
    requestId, adjustmentId: id, amountCents: positiveMoney, reason: reason('Say why the charge is reduced'),
  }), (input) => payments.creditCharge(input));
  define('payments:reverse', strict({ requestId, paymentId: id, reason: reason('Say why this entry is reversed') }),
    (input) => payments.reverse(input));
}
