import { LIMITS, STOCK_ADJUSTMENTS } from '../../shared/constants.js';
import {
  archiveInput, businessDate, byId, id, line, money, names, nothing, optionalText, paging, positiveMoney,
  quantity, quantityOrZero, reason, requestId, requireName, search, strict, version, z,
} from './fields.js';

const details = {
  code: line('Enter a code', 40),
  ...names,
  categoryId: z.int('Choose a category').positive('Choose a category'),
  description: optionalText(LIMITS.notes),
  rentalPriceCents: money,
  replacementPriceCents: positiveMoney.nullable(),
  lowStockThreshold: quantityOrZero.nullable(),
};

export function registerItems({ define }, { items, availability }) {
  define('items:list', strict({
    ...paging,
    search,
    categoryId: id.nullable().default(null),
    status: z.enum(['active', 'archived', 'all']).default('active'),
    stock: z.enum(['all', 'low', 'out', 'damaged', 'none_free']).default('all'),
    from: businessDate.optional(),
    to: businessDate.optional(),
  }), (input) => items.list(input));

  define('items:pick', strict({
    search, from: businessDate.optional(), to: businessDate.optional(),
    bookingId: id.optional(), limit: z.int().min(1).max(100).default(30),
  }), (input) => items.pick(input));

  define('items:get', byId, ({ id: itemId }) => items.get(itemId));
  define('items:suggestCode', nothing, () => items.suggestCode());
  define('items:movements', strict({ ...paging, itemId: id.optional() }), (input) => items.movements(input));
  define('items:create', requireName(strict({ requestId, ...details, openingQuantity: quantityOrZero })), (input) => items.create(input));
  define('items:update', requireName(strict({ id, version, ...details })), (input) => items.update(input));
  define('items:adjustStock', strict({
    requestId, itemId: id, type: z.enum(Object.keys(STOCK_ADJUSTMENTS)), quantity,
    reason: reason(),
  }), (input) => items.adjustStock(input));
  define('items:setArchived', archiveInput, (input) => items.setArchived(input));
  define('items:remove', byId, (input) => items.remove(input));
  define('items:conflicts', nothing, () => availability.conflicts());
}
