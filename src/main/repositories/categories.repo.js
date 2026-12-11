import { toRecord, toRecords } from './query.js';

/** Categories for equipment and food share one shape. Table names are constants here. */
const KINDS = {
  item: { table: 'categories', usedBy: 'items' },
  menu: { table: 'menu_categories', usedBy: 'menu_items' },
};

export function createCategoryRepository(context, kind) {
  const { table, usedBy } = KINDS[kind];
  const columns = `c.id, c.name_en, c.name_si, c.description, c.version, c.archived_at, c.created_at, c.updated_at,
    (SELECT COUNT(*) FROM ${usedBy} AS u WHERE u.category_id = c.id) AS used_count,
    (SELECT COUNT(*) FROM ${usedBy} AS u WHERE u.category_id = c.id AND u.archived_at IS NULL) AS active_count`;

  return {
    list: ({ includeArchived = false } = {}) => toRecords(context.sql(
      `SELECT ${columns} FROM ${table} AS c WHERE (:all = 1 OR c.archived_at IS NULL)
       ORDER BY c.archived_at IS NOT NULL, iif(c.name_en = '', c.name_si, c.name_en) COLLATE NOCASE`,
    ).all({ all: includeArchived ? 1 : 0 })),

    find: (id) => toRecord(context.sql(`SELECT ${columns} FROM ${table} AS c WHERE c.id = ?`).get(id)),

    findActiveByKey: (searchKey, exceptId = 0) => toRecord(context.sql(
      `SELECT id, name_en, name_si FROM ${table} WHERE search_key = ? AND archived_at IS NULL AND id <> ?`,
    ).get(searchKey, exceptId)),

    insert: (category) => Number(context.sql(
      `INSERT INTO ${table} (name_en, name_si, description, search_key, created_at, updated_at)
       VALUES (:nameEn, :nameSi, :description, :searchKey, :now, :now)`,
    ).run(category).lastInsertRowid),

    update: (category) => context.sql(
      `UPDATE ${table} SET name_en = :nameEn, name_si = :nameSi, description = :description,
         search_key = :searchKey, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run(category).changes,

    setArchived: ({ id, archivedAt, now }) => context.sql(
      `UPDATE ${table} SET archived_at = ?, version = version + 1, updated_at = ? WHERE id = ?`,
    ).run(archivedAt, now, id).changes,

    remove: (id) => context.sql(`DELETE FROM ${table} WHERE id = ?`).run(id).changes,
  };
}
