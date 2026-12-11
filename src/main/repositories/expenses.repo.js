import { likePattern } from '../../shared/text.js';
import { buildOrder, buildWhere, listPage, toRecord, toRecords } from './query.js';

const COLUMNS = `e.id, e.ref, e.type, e.category_id, c.name AS category_name, e.description, e.amount_cents, e.signed_cents,
  e.entry_date, e.method, e.reference, e.notes, e.reason, e.reverses_id, e.replaces_id, e.operator, e.created_at,
  original.ref AS reverses_ref, reversal.id AS reversed_by_id, reversal.ref AS reversed_by_ref,
  replaced.ref AS replaces_ref, replacement.ref AS replaced_by_ref`;
const FROM = `expenses AS e JOIN expense_categories AS c ON c.id = e.category_id
  LEFT JOIN expenses AS original ON original.id = e.reverses_id
  LEFT JOIN expenses AS reversal ON reversal.reverses_id = e.id
  LEFT JOIN expenses AS replaced ON replaced.id = e.replaces_id
  LEFT JOIN expenses AS replacement ON replacement.replaces_id = e.id`;

const SORTS = { date: 'e.entry_date', category: 'c.name COLLATE NOCASE', amount: 'e.amount_cents' };

/** Descriptions may be Sinhala, and the search term arrives without joiners. */
const plain = (column) => `replace(replace(${column}, char(8205), ''), char(8204), '')`;

const CATEGORY_COLUMNS = `c.id, c.name, c.version, c.archived_at, c.created_at, c.updated_at,
  (SELECT COUNT(*) FROM expenses AS e WHERE e.category_id = c.id) AS used_count`;

export function createExpenseRepository(context) {
  const conditionsOf = ({ search = '', from, to, categoryId, method }) => [
    [Boolean(from), 'e.entry_date >= :from', { from }],
    [Boolean(to), 'e.entry_date <= :to', { to }],
    [Boolean(categoryId), 'e.category_id = :categoryId', { categoryId }],
    [Boolean(method), 'e.method = :method', { method }],
    [search !== '', `e.ref LIKE :term ESCAPE '\\' OR e.reference LIKE :term ESCAPE '\\' OR c.search_key LIKE :term ESCAPE '\\'
       OR ${plain('e.description')} LIKE :term ESCAPE '\\'`, { term: likePattern(search) }],
  ];

  return {
    find: (id) => toRecord(context.sql(`SELECT ${COLUMNS} FROM ${FROM} WHERE e.id = ?`).get(id)),

    /** A reversed expense and its reversal are both listed, and cancel out in the total. */
    list(filter) {
      const conditions = conditionsOf(filter);
      const page = listPage(context, {
        select: COLUMNS, from: FROM, conditions, filter, order: buildOrder(SORTS, filter, 'e.entry_date DESC, e.id DESC'),
      });
      const { where, params } = buildWhere(conditions);
      const totals = toRecord(context.sql(
        `SELECT IFNULL(SUM(e.signed_cents), 0) AS total_cents FROM ${FROM} ${where}`,
      ).get(params));
      return { ...page, totals };
    },

    /** What was really spent in a period, and on how many expenses that still stand. */
    spent: ({ from, to }) => toRecord(context.sql(
      `SELECT IFNULL(SUM(e.signed_cents), 0) AS total_cents,
              IFNULL(SUM(e.type = 'expense' AND NOT EXISTS (SELECT 1 FROM expenses AS r WHERE r.reverses_id = e.id)), 0) AS count
       FROM expenses AS e WHERE e.entry_date BETWEEN :from AND :to`,
    ).get({ from, to })),

    insert: (entry) => Number(context.sql(
      `INSERT INTO expenses (ref, type, category_id, description, amount_cents, entry_date, method, reference, notes, reason,
         reverses_id, replaces_id, operator, created_at)
       VALUES (:ref, :type, :categoryId, :description, :amountCents, :entryDate, :method, :reference, :notes, :reason,
         :reversesId, :replacesId, :operator, :now)`,
    ).run({ reason: '', reversesId: null, replacesId: null, ...entry }).lastInsertRowid),

    // --- Categories ----------------------------------------------------------------

    listCategories: ({ includeArchived = false } = {}) => toRecords(context.sql(
      `SELECT ${CATEGORY_COLUMNS} FROM expense_categories AS c WHERE (:all = 1 OR c.archived_at IS NULL)
       ORDER BY c.archived_at IS NOT NULL, c.id`,
    ).all({ all: includeArchived ? 1 : 0 })),

    findCategory: (id) => toRecord(context.sql(`SELECT ${CATEGORY_COLUMNS} FROM expense_categories AS c WHERE c.id = ?`).get(id)),

    /** Archived names count too: the same name twice would split one cost over two lines. */
    findCategoryByKey: (key, exceptId = 0) => toRecord(context.sql(
      'SELECT id, name, archived_at FROM expense_categories WHERE search_key = ? AND id <> ?',
    ).get(key, exceptId)),

    insertCategory: (category) => Number(context.sql(
      'INSERT INTO expense_categories (name, search_key, created_at, updated_at) VALUES (:name, :searchKey, :now, :now)',
    ).run(category).lastInsertRowid),

    updateCategory: (category) => context.sql(
      `UPDATE expense_categories SET name = :name, search_key = :searchKey, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run(category).changes,

    setCategoryArchived: ({ id, archivedAt, now }) => context.sql(
      'UPDATE expense_categories SET archived_at = ?, version = version + 1, updated_at = ? WHERE id = ?',
    ).run(archivedAt, now, id).changes,

    removeCategory: (id) => context.sql('DELETE FROM expense_categories WHERE id = ?').run(id).changes,
  };
}
