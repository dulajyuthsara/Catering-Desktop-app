import { z } from 'zod';
import { LIMITS, PAYMENT_METHODS } from '../../shared/constants.js';
import { isBusinessDate, isClockTime, isMonth } from '../../shared/dates.js';
import { MAX_CENTS } from '../../shared/money.js';
import { cleanLine, cleanText } from '../../shared/text.js';

/**
 * Building blocks for IPC schemas. Every payload is a strict object, so unknown keys
 * are refused, and every text is cleaned and measured here, before a service sees it.
 * Messages are written for staff, because the form shows them beside the field.
 */

export { z };

/** Raw input may be a little longer than the limit, because cleaning can shorten it. */
const raw = (max) => z.string().max(max * 2 + 100, 'This text is too long');

export const line = (message = 'This is needed', max = LIMITS.shortText) => raw(max).transform(cleanLine)
  .pipe(z.string().min(1, message).max(max, `Use ${max} characters or fewer`));
/**
 * Text that may be empty but must be sent. There is deliberately no default: with one, an
 * update that left the field out would silently erase what is stored.
 */
export const optionalLine = (max = LIMITS.shortText) => raw(max).transform(cleanLine)
  .pipe(z.string().max(max, `Use ${max} characters or fewer`));
export const optionalText = (max = LIMITS.notes) => raw(max).transform(cleanText)
  .pipe(z.string().max(max, `Use ${max} characters or fewer`));
export const requiredText = (message, max) => raw(max).transform(cleanText)
  .pipe(z.string().min(1, message).max(max, `Use ${max} characters or fewer`));

export const reason = (message = 'Write a short reason') => line(message, LIMITS.reason);
export const search = optionalLine(LIMITS.shortText).default('');

export const id = z.int().positive();
export const version = z.int().positive();
export const requestId = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);
/** Given out by the backup catalogue. The page never sends a path. */
export const backupToken = z.string().regex(/^[A-Za-z0-9_-]{8,128}$/, 'Choose a backup again');
export const quantity = z.int('Use whole numbers').min(1, 'Enter 1 or more').max(LIMITS.quantity, 'This number is too large');
export const quantityOrZero = z.int('Use whole numbers').min(0, 'Enter 0 or more').max(LIMITS.quantity, 'This number is too large');
export const money = z.int('Enter an amount').min(0, 'Enter 0 or more').max(MAX_CENTS, 'This amount is too large');
export const positiveMoney = z.int('Enter an amount').min(1, 'Enter an amount above zero').max(MAX_CENTS, 'This amount is too large');
export const businessDate = z.string('Choose a date').refine(isBusinessDate, 'Choose a valid date');
export const clockTime = z.string().refine(isClockTime, 'Enter a valid time');
export const month = z.string().refine(isMonth, 'Choose a month');
export const paymentMethod = z.enum(Object.keys(PAYMENT_METHODS), 'Choose how it was paid');

/** English and Sinhala names. At least one is needed (Q17). */
export const names = {
  nameEn: optionalLine(LIMITS.name),
  nameSi: optionalLine(LIMITS.name),
};
export const requireName = (schema) => schema.refine(
  (value) => value.nameEn !== '' || value.nameSi !== '',
  { path: ['nameEn'], message: 'Enter a name in English or Sinhala' },
);

export const paging = {
  page: z.int().min(1).max(100_000).default(1),
  pageSize: z.int().min(1).max(LIMITS.pageSize).default(25),
  sort: z.string().max(40).optional(),
  direction: z.enum(['asc', 'desc']).optional(),
};

export const strict = (shape) => z.strictObject(shape);
export const byId = strict({ id });
export const archiveInput = strict({ id, archived: z.boolean() });
/** For calls that take nothing. Accepts undefined or an empty object only. */
export const nothing = strict({}).default({});
