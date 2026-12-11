import { LIMITS } from '../../shared/constants.js';
import {
  archiveInput, businessDate, byId, id, line, nothing, optionalLine, optionalText, paging, paymentMethod, positiveMoney,
  reason, requestId, search, strict, version, z,
} from './fields.js';

const categoryName = line('Enter a name for this category', 80);

/** Q24: there is no booking field, and unknown fields are refused. */
const details = {
  categoryId: z.int('Choose a category').positive('Choose a category'),
  description: line('Say what was paid for', LIMITS.name),
  amountCents: positiveMoney,
  entryDate: businessDate,
  method: paymentMethod,
  reference: optionalLine(LIMITS.shortText),
  notes: optionalText(LIMITS.notes),
};

export function registerExpenses({ define }, { expenseCategories, expenses }) {
  define('expenseCategories:list', strict({ includeArchived: z.boolean().default(false) }).default({ includeArchived: false }),
    (input) => expenseCategories.list(input));
  define('expenseCategories:create', strict({ requestId, name: categoryName }), (input) => expenseCategories.create(input));
  define('expenseCategories:update', strict({ id, version, name: categoryName }), (input) => expenseCategories.update(input));
  define('expenseCategories:setArchived', archiveInput, (input) => expenseCategories.setArchived(input));
  define('expenseCategories:remove', byId, (input) => expenseCategories.remove(input));

  define('expenses:list', strict({
    ...paging, search, from: businessDate.optional(), to: businessDate.optional(), categoryId: id.optional(), method: paymentMethod.optional(),
  }), (input) => expenses.list(input));
  define('expenses:thisMonth', nothing, () => expenses.thisMonth());
  define('expenses:record', strict({ requestId, ...details }), (input) => expenses.record(input));
  define('expenses:correct', strict({ requestId, expenseId: id, ...details, reason: reason('Say what was wrong') }),
    (input) => expenses.correct(input));
  define('expenses:reverse', strict({ requestId, expenseId: id, reason: reason('Say why this expense is reversed') }),
    (input) => expenses.reverse(input));
}
