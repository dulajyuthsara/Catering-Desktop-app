import { PAYMENT_METHODS } from '../../shared/constants.js';
import { formatMonth, monthEnd, monthOf, monthStart } from '../../shared/dates.js';
import { formatMoney } from '../../shared/money.js';
import { searchKey } from '../../shared/text.js';
import { invalidState, notFound, staleVersion, validationError } from '../domain/errors.js';
import { createExpenseRepository } from '../repositories/expenses.repo.js';

/** The nine costs the client named, and any that staff add (Q23). */
export function createExpenseCategoryService(context) {
  const expenses = createExpenseRepository(context);

  function requireCategory(id) {
    const category = expenses.findCategory(id);
    if (!category) throw notFound('This category');
    return category;
  }

  function checkName(name, exceptId) {
    const same = expenses.findCategoryByKey(searchKey(name), exceptId);
    if (!same) return;
    throw validationError(`There is already a category called ${same.name}${same.archivedAt ? ', which is archived. Restore it instead' : ''}.`,
      { name: 'Already used' });
  }

  const audit = (action, id, name, summary, extra = {}) => context.audit({
    action: `category.${action}`, entityType: 'expense_category', entityId: id, entityRef: name, summary, ...extra,
  });

  return {
    list: (filter) => expenses.listCategories(filter),
    find: (id) => expenses.findCategory(id),

    create(input) {
      return context.once('expense_category.create', input, () => {
        context.requireOperator();
        checkName(input.name);
        const id = expenses.insertCategory({ name: input.name, searchKey: searchKey(input.name), now: context.timestamp() });
        audit('created', id, input.name, `Added the expense category ${input.name}`);
        return { id };
      });
    },

    update({ id, version, name }) {
      return context.write(() => {
        context.requireOperator();
        const before = requireCategory(id);
        checkName(name, id);
        const changes = expenses.updateCategory({ id, version, name, searchKey: searchKey(name), now: context.timestamp() });
        if (changes !== 1) throw staleVersion('This category');
        audit('updated', id, name, `Renamed the expense category ${before.name} to ${name}`, { before: { name: before.name }, after: { name } });
        return { id };
      });
    },

    /** Old expenses keep an archived category. It is only no longer offered for new ones. */
    setArchived({ id, archived }) {
      return context.write(() => {
        context.requireOperator();
        const category = requireCategory(id);
        if (archived === (category.archivedAt !== null)) return { id };
        const now = context.timestamp();
        expenses.setCategoryArchived({ id, archivedAt: archived ? now : null, now });
        audit(archived ? 'archived' : 'restored', id, category.name,
          `${archived ? 'Archived' : 'Restored'} the expense category ${category.name}`);
        return { id };
      });
    },

    remove({ id }) {
      return context.write(() => {
        context.requireOperator();
        const category = requireCategory(id);
        if (category.usedCount > 0) {
          throw invalidState(`${category.name} has ${category.usedCount} expenses, so it can be archived but not deleted.`);
        }
        expenses.removeCategory(id);
        audit('deleted', id, category.name, `Deleted the unused expense category ${category.name}`);
        return { id };
      });
    },
  };
}

/**
 * General business costs, never tied to an event (Q24). Posted entries are never edited
 * (F-06). A correction counts in the month it is made, so earlier months stay as reported.
 */
export function createExpenseService(context, services) {
  const expenses = createExpenseRepository(context);
  const money = (cents) => formatMoney(cents, services.settings.section('preferences').currencySymbol);

  /** A correction may keep the archived category of the expense it replaces. */
  function check({ categoryId, entryDate }, original = null) {
    const category = services.expenseCategories.find(categoryId);
    if (!category) throw validationError('Choose a category.', { categoryId: 'Choose a category' });
    if (category.archivedAt && original?.categoryId !== categoryId) {
      throw validationError('This category is archived. Choose another one.', { categoryId: 'This category is archived' });
    }
    if (entryDate > context.today()) {
      throw validationError('Record an expense on the day it is paid. This date is in the future.', { entryDate: 'This date is in the future' });
    }
    return category;
  }

  function requireStanding(id) {
    const expense = expenses.find(id);
    if (!expense) throw notFound('This expense');
    if (expense.type === 'reversal') throw invalidState('This entry is a reversal. To bring the expense back, record it again.');
    if (expense.reversedById) throw invalidState(`${expense.ref} was already reversed by ${expense.reversedByRef}.`);
    return expense;
  }

  function post(entry) {
    const { text: ref } = context.nextNumber('expense');
    const id = expenses.insert({ ...entry, ref, operator: context.requireOperator(), now: context.timestamp() });
    return { id, ref };
  }

  const audit = (action, { id, ref }, summary, extra = {}) => context.audit({
    action, entityType: 'expense', entityId: id, entityRef: ref, summary, ...extra,
  });

  const postReversal = (expense, reason) => post({
    type: 'reversal', categoryId: expense.categoryId, description: expense.description, amountCents: expense.amountCents,
    entryDate: context.today(), method: expense.method, reference: expense.reference, notes: '', reason, reversesId: expense.id,
  });

  const detailsOf = ({ categoryId, description, amountCents, entryDate, method, reference, notes }) => (
    { categoryId, description, amountCents, entryDate, method, reference, notes });

  return {
    list: (filter) => context.read(() => expenses.list(filter)),

    thisMonth() {
      const month = monthOf(context.today());
      return { month, ...expenses.spent({ from: monthStart(month), to: monthEnd(month) }) };
    },

    record(input) {
      return context.once('expenses.record', input, () => {
        context.requireOperator();
        const category = check(input);
        const result = post({ type: 'expense', ...detailsOf(input) });
        audit('expense.recorded', result,
          `Recorded an expense of ${money(input.amountCents)} for ${category.name}, paid by ${PAYMENT_METHODS[input.method].toLowerCase()}`,
          { after: { amountCents: input.amountCents, entryDate: input.entryDate, category: category.name } });
        return result;
      });
    },

    reverse(input) {
      return context.once('expenses.reverse', input, () => {
        context.requireOperator();
        const expense = requireStanding(input.expenseId);
        const result = postReversal(expense, input.reason);
        audit('expense.reversed', expense, `Reversed ${expense.ref} of ${money(expense.amountCents)} with ${result.ref}`,
          { reason: input.reason, after: { amountCents: expense.amountCents } });
        return result;
      });
    },

    /** A full reversal and a new entry together, or neither. */
    correct(input) {
      return context.once('expenses.correct', input, () => {
        context.requireOperator();
        const expense = requireStanding(input.expenseId);
        const category = check(input, expense);
        const after = detailsOf(input);
        const before = detailsOf(expense);
        const changed = Object.keys(after).filter((key) => after[key] !== before[key]);
        if (changed.length === 0) throw validationError('Nothing is different from what was recorded.');
        const currentMonth = monthOf(context.today());
        if (monthOf(expense.entryDate) < currentMonth && monthOf(input.entryDate) < currentMonth) {
          throw validationError(
            `A correction counts in the month it is made, so that ${formatMonth(monthOf(expense.entryDate))} stays as reported. Use a date in ${formatMonth(currentMonth)}.`,
            { entryDate: `Use a date in ${formatMonth(currentMonth)}` },
          );
        }
        const reversal = postReversal(expense, input.reason);
        const result = post({ type: 'expense', ...after, reason: input.reason, replacesId: expense.id });
        audit('expense.corrected', expense,
          `Corrected ${expense.ref} of ${money(expense.amountCents)}: now ${result.ref} of ${money(input.amountCents)} for ${category.name}`,
          { reason: input.reason, before: { amountCents: expense.amountCents, entryDate: expense.entryDate, category: expense.categoryName },
            after: { amountCents: input.amountCents, entryDate: input.entryDate, category: category.name } });
        return { ...result, reversalRef: reversal.ref };
      });
    },
  };
}
