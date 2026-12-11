import { likePattern } from '../../shared/text.js';
import { buildWhere, toRecord, toRecords } from './query.js';

/**
 * PC-09: the only place a food cost is read. Plates and bookings take it from here, so a
 * recipe could supply this value later without changing them.
 */
const ITEM_COLUMNS = `m.id, m.code, m.name_en, m.name_si, m.category_id, c.name_en AS category_name_en,
  c.name_si AS category_name_si, m.description, m.serving_unit, m.selling_price_cents, m.cost_cents, m.notes,
  m.version, m.archived_at, m.created_at, m.updated_at`;
const ITEM_FROM = 'menu_items AS m JOIN menu_categories AS c ON c.id = m.category_id';

const TEMPLATE_COLUMNS = `t.id, t.name, t.servings, t.agreed_price_cents, t.notes, t.version, t.archived_at,
  t.created_at, t.updated_at,
  (SELECT COUNT(*) FROM menu_template_items AS ti WHERE ti.template_id = t.id) AS item_count,
  (SELECT COUNT(*) FROM menu_template_items AS ti JOIN menu_items AS m ON m.id = ti.menu_item_id
   WHERE ti.template_id = t.id AND m.archived_at IS NOT NULL) AS archived_item_count`;

/** Food items, and the saved plates made from them. */
export function createMenuRepository(context) {
  return {
    findItem: (id) => toRecord(context.sql(`SELECT ${ITEM_COLUMNS} FROM ${ITEM_FROM} WHERE m.id = ?`).get(id)),

    findItemByCode: (code) => toRecord(context.sql('SELECT id, code FROM menu_items WHERE code = ?').get(code)),

    /** Every match. A menu has hundreds of items, not millions. */
    searchItems({ search = '', categoryId = null, status = 'active', cost = 'all' } = {}) {
      const { where, params } = buildWhere([
        [status === 'active', 'm.archived_at IS NULL'],
        [status === 'archived', 'm.archived_at IS NOT NULL'],
        [categoryId !== null, 'm.category_id = :categoryId', { categoryId }],
        [cost === 'missing', 'm.cost_cents IS NULL'],
        [search !== '', "m.search_key LIKE :search ESCAPE '\\'", { search: likePattern(search) }],
      ]);
      return toRecords(context.sql(
        `SELECT ${ITEM_COLUMNS} FROM ${ITEM_FROM} ${where}
         ORDER BY iif(m.name_en = '', m.name_si, m.name_en) COLLATE NOCASE, m.id`,
      ).all(params));
    },

    insertItem: (item) => Number(context.sql(
      `INSERT INTO menu_items (code, name_en, name_si, category_id, description, serving_unit, selling_price_cents,
         cost_cents, notes, search_key, created_at, updated_at)
       VALUES (:code, :nameEn, :nameSi, :categoryId, :description, :servingUnit, :sellingPriceCents,
         :costCents, :notes, :searchKey, :now, :now)`,
    ).run(item).lastInsertRowid),

    updateItem: (item) => context.sql(
      `UPDATE menu_items SET code = :code, name_en = :nameEn, name_si = :nameSi, category_id = :categoryId,
         description = :description, serving_unit = :servingUnit, selling_price_cents = :sellingPriceCents,
         cost_cents = :costCents, notes = :notes, search_key = :searchKey, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run(item).changes,

    setItemArchived: ({ id, archivedAt, now }) => context.sql(
      'UPDATE menu_items SET archived_at = ?, version = version + 1, updated_at = ? WHERE id = ?',
    ).run(archivedAt, now, id).changes,

    removeItem: (id) => context.sql('DELETE FROM menu_items WHERE id = ?').run(id).changes,

    /** Bookings of any status, because each one keeps a reference to the item. */
    bookingCount: (itemId) => context.sql(
      `SELECT COUNT(DISTINCT bm.booking_id) AS n FROM booking_menu_items AS bmi
       JOIN booking_menus AS bm ON bm.id = bmi.booking_menu_id WHERE bmi.menu_item_id = ?`,
    ).get(itemId).n,

    /** Saved plates with this item, archived ones too. */
    templatesUsing: (itemId) => toRecords(context.sql(
      `SELECT t.id, t.name, t.archived_at, ti.portions FROM menu_template_items AS ti
       JOIN menu_templates AS t ON t.id = ti.template_id
       WHERE ti.menu_item_id = ? ORDER BY t.archived_at IS NOT NULL, t.name COLLATE NOCASE, t.id`,
    ).all(itemId)),

    listTemplates: ({ includeArchived = false } = {}) => toRecords(context.sql(
      `SELECT ${TEMPLATE_COLUMNS} FROM menu_templates AS t WHERE (:all = 1 OR t.archived_at IS NULL)
       ORDER BY t.archived_at IS NOT NULL, t.name COLLATE NOCASE, t.id`,
    ).all({ all: includeArchived ? 1 : 0 })),

    findTemplate: (id) => toRecord(context.sql(
      `SELECT ${TEMPLATE_COLUMNS} FROM menu_templates AS t WHERE t.id = ?`,
    ).get(id)),

    templateItems: (templateId) => toRecords(context.sql(
      'SELECT menu_item_id, portions FROM menu_template_items WHERE template_id = ? ORDER BY sort_order',
    ).all(templateId)),

    insertTemplate: (template) => Number(context.sql(
      `INSERT INTO menu_templates (name, servings, agreed_price_cents, notes, created_at, updated_at)
       VALUES (:name, :servings, :agreedPriceCents, :notes, :now, :now)`,
    ).run(template).lastInsertRowid),

    updateTemplate: (template) => context.sql(
      `UPDATE menu_templates SET name = :name, servings = :servings, agreed_price_cents = :agreedPriceCents,
         notes = :notes, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run(template).changes,

    /** A saved plate is only a starting point for staff, so its lines are simply replaced. */
    replaceTemplateItems(templateId, items) {
      context.sql('DELETE FROM menu_template_items WHERE template_id = ?').run(templateId);
      const insert = context.sql(
        'INSERT INTO menu_template_items (template_id, menu_item_id, portions, sort_order) VALUES (?, ?, ?, ?)',
      );
      items.forEach(({ menuItemId, portions }, index) => insert.run(templateId, menuItemId, portions, index + 1));
    },

    setTemplateArchived: ({ id, archivedAt, now }) => context.sql(
      'UPDATE menu_templates SET archived_at = ?, version = version + 1, updated_at = ? WHERE id = ?',
    ).run(archivedAt, now, id).changes,
  };
}
