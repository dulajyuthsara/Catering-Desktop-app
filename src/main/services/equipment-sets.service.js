import { displayName } from '../../shared/text.js';
import { notFound, staleVersion, validationError } from '../domain/errors.js';
import { createEquipmentSetsRepository } from '../repositories/equipment-sets.repo.js';

const DETAIL_FIELDS = ['nameEn', 'nameSi', 'priceCents', 'notes'];
const pick = (source, fields) => Object.fromEntries(fields.map((field) => [field, source[field]]));

/**
 * Equipment sets (ADR 0011, PC-32): rental items rented together for one price that the owner
 * types. A set is only a list and a price. A booking copies both when the set is added, and
 * its stock, trips and losses stay on the items.
 */
export function createEquipmentSetService(context, services) {
  const sets = createEquipmentSetsRepository(context);

  function requireSet(id) {
    const set = sets.find(id);
    if (!set) throw notFound('This equipment set');
    return set;
  }

  /** Through the item service, which owns rental items. Null when there is no such item. */
  function findItem(id) {
    try {
      return services.items.requireForBooking([id]).get(id);
    } catch (error) {
      if (error.code === 'NOT_FOUND') return null;
      throw error;
    }
  }

  /** Sets with their items, in the order staff put them. */
  function withItems(rows) {
    const byId = new Map(rows.map((row) => [row.id, { ...row, items: [] }]));
    for (const line of sets.itemsOf([...byId.keys()])) {
      byId.get(line.setId)?.items.push({
        itemId: line.itemId, itemCode: line.itemCode, nameEn: line.nameEn, nameSi: line.nameSi, quantity: line.quantity,
        rentalPriceCents: line.rentalPriceCents, replacementPriceCents: line.replacementPriceCents, archivedAt: line.archivedAt,
      });
    }
    return [...byId.values()].map((set) => ({
      ...set,
      // What the items would cost one by one, so the owner can compare it with the set price.
      itemsPriceCents: set.items.reduce((total, item) => total + item.rentalPriceCents * item.quantity, 0),
    }));
  }

  /** Field names match the rows of the form. A set holds each item once, and only items in use. */
  function checkDetails(input, id = null) {
    const same = sets.findByName(input.nameEn);
    if (same && same.id !== id) {
      throw validationError(`There is already a set called ${same.nameEn}. Use another name.`, { nameEn: 'Already used by another set' });
    }
    const before = new Set(id ? sets.itemsOf([id]).map((line) => line.itemId) : []);
    const seen = new Set();
    input.items.forEach(({ itemId }, index) => {
      const refuse = (message, hint) => validationError(message, { [`items.${index}.itemId`]: hint });
      const item = findItem(itemId);
      if (!item) throw refuse('A rental item in this set could not be found. Remove it and choose another one.', 'Could not be found');
      if (seen.has(itemId)) throw refuse(`${displayName(item)} is in this set twice. Keep one line and change its quantity.`, 'Already in this set');
      if (item.archivedAt && !before.has(itemId)) {
        throw refuse(`${displayName(item)} is archived. Choose another item, or restore it under Rental items first.`, 'This item is archived');
      }
      seen.add(itemId);
    });
  }

  const forAudit = (details) => ({ ...pick(details, DETAIL_FIELDS), items: details.items.map(({ itemId, quantity }) => ({ itemId, quantity })) });

  return {
    list: ({ search = '', status = 'active' } = {}) => context.read(() => withItems(sets.search({ search, status }))),

    /** For the booking editor: sets that can be added now. */
    pick: ({ search = '', limit = 30 } = {}) => context.read(() => withItems(sets.search({ search, status: 'active' }).slice(0, limit))),

    get: (id) => context.read(() => withItems([requireSet(id)])[0]),

    /** The catalogue copy of each set a booking adds, keyed by id. Throws if one is missing. */
    requireForBooking: (ids) => new Map(withItems(ids.map(requireSet)).map((set) => [set.id, set])),

    create(input) {
      return context.once('equipmentSets.create', input, () => {
        context.requireOperator();
        checkDetails(input);
        const id = sets.insert({ ...pick(input, DETAIL_FIELDS), now: context.timestamp() });
        sets.replaceItems(id, input.items);
        context.audit({
          action: 'equipment_set.created', entityType: 'equipment_set', entityId: id, entityRef: input.nameEn,
          summary: `Made the equipment set ${input.nameEn}`, after: forAudit(input),
        });
        return { id };
      });
    },

    update(input) {
      return context.write(() => {
        context.requireOperator();
        const stored = withItems([requireSet(input.id)])[0];
        checkDetails(input, input.id);
        const changes = sets.update({ ...pick(input, DETAIL_FIELDS), id: input.id, version: input.version, now: context.timestamp() });
        if (changes !== 1) throw staleVersion('This equipment set');
        sets.replaceItems(input.id, input.items);
        context.audit({
          action: 'equipment_set.updated', entityType: 'equipment_set', entityId: input.id, entityRef: input.nameEn,
          // Bookings keep the copy they made, so this changes no booking (F-05).
          summary: `Changed the equipment set ${input.nameEn}`, before: forAudit(stored), after: forAudit(input),
        });
        return { id: input.id };
      });
    },

    setArchived({ id, archived }) {
      return context.write(() => {
        context.requireOperator();
        const set = requireSet(id);
        if (archived === (set.archivedAt !== null)) return { id };
        const now = context.timestamp();
        if (sets.setArchived({ id, version: set.version, archivedAt: archived ? now : null, now }) !== 1) throw staleVersion('This equipment set');
        context.audit({
          action: archived ? 'equipment_set.archived' : 'equipment_set.restored', entityType: 'equipment_set', entityId: id,
          entityRef: set.nameEn, summary: `${archived ? 'Archived' : 'Restored'} the equipment set ${set.nameEn}`,
        });
        return { id };
      });
    },
  };
}
