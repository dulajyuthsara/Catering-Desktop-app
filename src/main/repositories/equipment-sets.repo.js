import { likePattern, searchKey } from '../../shared/text.js';
import { buildWhere, toRecord, toRecords } from './query.js';

/**
 * Equipment sets that staff make and price themselves (ADR 0011, PC-32). A booking copies
 * a set when it is added (booking_sets in bookings.repo.js), so nothing here changes a
 * booking. Writes run inside the caller's IMMEDIATE transaction.
 */
const SET_COLUMNS = `s.id, s.name_en, s.name_si, s.price_cents, s.notes, s.version, s.archived_at,
  s.created_at, s.updated_at`;

const COUNTS = `
  (SELECT COUNT(*) FROM equipment_set_items AS si WHERE si.set_id = s.id) AS item_count,
  (SELECT IFNULL(SUM(si.quantity), 0) FROM equipment_set_items AS si WHERE si.set_id = s.id) AS unit_count,
  (SELECT COUNT(*) FROM equipment_set_items AS si JOIN items AS i ON i.id = si.item_id
   WHERE si.set_id = s.id AND i.archived_at IS NOT NULL) AS archived_item_count`;

const keyOf = ({ nameEn, nameSi }) => searchKey(nameEn, nameSi);

export function createEquipmentSetsRepository(context) {
  return {
    find: (id) => toRecord(context.sql(`SELECT ${SET_COLUMNS} FROM equipment_sets AS s WHERE s.id = ?`).get(id)),

    /** Case-insensitive, archived sets included: the name stays taken (equipment_sets_by_name). */
    findByName: (nameEn) => toRecord(context.sql(
      'SELECT id, name_en FROM equipment_sets WHERE name_en = ? COLLATE NOCASE',
    ).get(nameEn)),

    /** Every match. A business has tens of sets, not thousands. */
    search({ search = '', status = 'active' } = {}) {
      const { where, params } = buildWhere([
        [status === 'active', 's.archived_at IS NULL'],
        [status === 'archived', 's.archived_at IS NOT NULL'],
        [search !== '', "s.search_key LIKE :search ESCAPE '\\'", { search: likePattern(search) }],
      ]);
      return toRecords(context.sql(
        `SELECT ${SET_COLUMNS}, ${COUNTS} FROM equipment_sets AS s ${where} ORDER BY s.name_en COLLATE NOCASE, s.id`,
      ).all(params));
    },

    /** The contents of several sets at once, with each item's current catalogue values. */
    itemsOf(setIds) {
      if (setIds.length === 0) return [];
      return toRecords(context.sql(
        `SELECT si.set_id, si.item_id, si.quantity, si.sort_order, i.code AS item_code, i.name_en, i.name_si,
                i.rental_price_cents, i.replacement_price_cents, i.archived_at
         FROM equipment_set_items AS si JOIN items AS i ON i.id = si.item_id
         WHERE si.set_id IN (SELECT value FROM json_each(:setIds))
         ORDER BY si.set_id, si.sort_order`,
      ).all({ setIds: JSON.stringify(setIds) }));
    },

    insert: (set) => Number(context.sql(
      `INSERT INTO equipment_sets (name_en, name_si, price_cents, notes, search_key, created_at, updated_at)
       VALUES (:nameEn, :nameSi, :priceCents, :notes, :searchKey, :now, :now)`,
    ).run({
      nameEn: set.nameEn, nameSi: set.nameSi, priceCents: set.priceCents, notes: set.notes,
      searchKey: keyOf(set), now: set.now,
    }).lastInsertRowid),

    update: (set) => context.sql(
      `UPDATE equipment_sets SET name_en = :nameEn, name_si = :nameSi, price_cents = :priceCents, notes = :notes,
         search_key = :searchKey, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run({
      id: set.id, version: set.version, nameEn: set.nameEn, nameSi: set.nameSi, priceCents: set.priceCents,
      notes: set.notes, searchKey: keyOf(set), now: set.now,
    }).changes,

    setArchived: ({ id, version, archivedAt, now }) => context.sql(
      `UPDATE equipment_sets SET archived_at = :archivedAt, version = version + 1, updated_at = :now
       WHERE id = :id AND version = :version`,
    ).run({ id, version, archivedAt, now }).changes,

    /** Bookings keep their own copy, so the catalogue contents are simply written again. */
    replaceItems(setId, items) {
      context.sql('DELETE FROM equipment_set_items WHERE set_id = ?').run(setId);
      const insert = context.sql(
        'INSERT INTO equipment_set_items (set_id, item_id, quantity, sort_order) VALUES (?, ?, ?, ?)',
      );
      items.forEach(({ itemId, quantity }, index) => insert.run(setId, itemId, quantity, index));
    },

    /** Booked set lines that came from this set, in bookings of any status. */
    usedBy: (setId) => context.sql('SELECT COUNT(*) AS n FROM booking_sets WHERE set_id = ?').get(setId).n,
  };
}
