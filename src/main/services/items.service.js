import { STOCK_ADJUSTMENTS } from '../../shared/constants.js';
import { displayName, searchKey } from '../../shared/text.js';
import { AppError, invalidState, notFound, staleVersion, validationError } from '../domain/errors.js';
import { createItemRepository } from '../repositories/items.repo.js';
import { pageArray } from '../repositories/query.js';

const SORTS = {
  name: (item) => displayName(item).toLowerCase(),
  code: (item) => item.code.toLowerCase(),
  category: (item) => (item.categoryNameEn || item.categoryNameSi).toLowerCase(),
  owned: (item) => item.ownedQty,
  available: (item) => item.availableQty,
  out: (item) => item.outQty,
  damaged: (item) => item.damagedQty,
  price: (item) => item.rentalPriceCents,
};

/** How each manual adjustment moves units. The schema checks the same rules again. */
const ADJUSTMENT_DELTAS = {
  purchase: (n) => ({ onHandDelta: n }),
  count_increase: (n) => ({ onHandDelta: n }),
  count_decrease: (n) => ({ onHandDelta: -n }),
  disposal: (n) => ({ onHandDelta: -n }),
  damage_in_store: (n) => ({ onHandDelta: -n, damagedDelta: n }),
  repair: (n) => ({ onHandDelta: n, damagedDelta: -n }),
  write_off: (n) => ({ damagedDelta: -n }),
};

const DETAIL_FIELDS = [
  'code', 'nameEn', 'nameSi', 'categoryId', 'description', 'rentalPriceCents', 'replacementPriceCents', 'lowStockThreshold',
];
const pick = (record, fields) => Object.fromEntries(fields.map((field) => [field, record[field]]));

export function createItemService(context, services) {
  const items = createItemRepository(context);

  function requireItem(id) {
    const item = items.find(id);
    if (!item) throw notFound('This item');
    return item;
  }

  /** PC-05: compared with the units free today. No threshold means no warning. */
  const isLow = (item) => item.lowStockThreshold !== null && item.archivedAt === null
    && item.availableQty < item.lowStockThreshold;

  const withStock = (records, period) => services.availability.annotate(records, period)
    .map((item) => ({ ...item, isLowStock: isLow(item) }));

  function checkDetails(input, existing = null) {
    const category = services.itemCategories.find(input.categoryId);
    if (!category) throw validationError('Choose a category.', { categoryId: 'Choose a category' });
    if (category.archivedAt && existing?.categoryId !== input.categoryId) {
      throw validationError('This category is archived. Choose another one.', { categoryId: 'This category is archived' });
    }
    const sameCode = items.findByCode(input.code);
    if (sameCode && sameCode.id !== existing?.id) {
      throw validationError(`The code ${input.code} is already used by another item.`, { code: 'Already used' });
    }
  }

  const service = {
    list(filter = {}) {
      const { stock = 'all', sort, direction, from, to } = filter;
      let rows = context.read(() => withStock(items.search(filter), from && to ? { from, to } : {}));
      if (stock === 'low') rows = rows.filter((item) => item.isLowStock);
      if (stock === 'out') rows = rows.filter((item) => item.outQty > 0);
      if (stock === 'damaged') rows = rows.filter((item) => item.damagedQty > 0);
      if (stock === 'none_free') rows = rows.filter((item) => item.availableQty <= 0);
      if (Object.hasOwn(SORTS, sort ?? '')) {
        const key = SORTS[sort];
        const sign = direction === 'desc' ? -1 : 1;
        rows = rows.toSorted((a, b) => sign * (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
      }
      return pageArray(rows, filter);
    },

    /** Items to add to a booking, with what is free for its dates. */
    pick({ search = '', from, to, bookingId = 0, limit = 30 }) {
      return context.read(() => withStock(
        items.search({ search, status: 'active' }).slice(0, limit),
        { from, to, excludeBookingId: bookingId },
      ));
    },

    get(id) {
      return context.read(() => {
        const [item] = withStock([requireItem(id)]);
        return {
          ...item,
          lostQty: items.lostTotal(id),
          writtenOffQty: items.writtenOffTotal(id),
          canDelete: !items.isReferenced(id),
          bookings: items.currentBookings(id),
          conflicts: services.availability.conflicts({ itemId: id }),
          timeline: services.availability.timeline(id),
        };
      });
    },

    /** Items in use with what is free in a period, for the stock report. */
    withAvailability: ({ from, to, categoryId = null }) => withStock(items.search({ categoryId, status: 'active' }), { from, to }),

    movements: (filter) => items.movements(filter),

    /** Catalogue details to copy into booking lines (F-05). */
    requireForBooking: (ids) => new Map(ids.map((id) => [id, requireItem(id)])),

    /** Posts the stock side of a trip or incident, inside the caller's transaction. */
    move(movement) {
      items.insertMovement({ ...movement, operator: context.requireOperator(), now: context.timestamp() });
      return requireItem(movement.itemId);
    },

    suggestCode() {
      const numbers = items.search({ status: 'all' })
        .map((item) => /^ITM-(\d+)$/i.exec(item.code)).filter(Boolean).map((match) => Number(match[1]));
      return `ITM-${String(Math.max(0, ...numbers) + 1).padStart(3, '0')}`;
    },

    create(input) {
      return context.once('items.create', input, () => {
        const operator = context.requireOperator();
        checkDetails(input);
        const now = context.timestamp();
        const id = items.insert({
          ...pick(input, DETAIL_FIELDS), searchKey: searchKey(input.code, input.nameEn, input.nameSi), now,
        });
        if (input.openingQuantity > 0) {
          items.insertMovement({
            itemId: id, type: 'opening', onHandDelta: input.openingQuantity,
            reason: 'Opening stock', movedOn: context.today(), operator, now,
          });
        }
        context.audit({
          action: 'item.created', entityType: 'item', entityId: id, entityRef: input.code,
          summary: `Added ${displayName(input)} with ${input.openingQuantity} units`,
          after: { ...pick(input, DETAIL_FIELDS), openingQuantity: input.openingQuantity },
        });
        return { id };
      });
    },

    update(input) {
      return context.write(() => {
        context.requireOperator();
        const before = requireItem(input.id);
        checkDetails(input, before);
        const changes = items.update({
          ...pick(input, DETAIL_FIELDS), id: input.id, version: input.version,
          searchKey: searchKey(input.code, input.nameEn, input.nameSi), now: context.timestamp(),
        });
        if (changes !== 1) throw staleVersion('This item');
        // F-05: bookings keep their own copy of the name and prices.
        context.audit({
          action: 'item.updated', entityType: 'item', entityId: input.id, entityRef: input.code,
          summary: `Changed ${displayName(input)}`,
          before: pick(before, DETAIL_FIELDS), after: pick(input, DETAIL_FIELDS),
        });
        return { id: input.id };
      });
    },

    /**
     * Records a physical change. A true count is always saved, even if it leaves a future
     * booking short. The bookings affected are returned so staff can call them (ST-02).
     */
    adjustStock(input) {
      return context.once('items.adjustStock', input, () => {
        const operator = context.requireOperator();
        const { itemId, type, quantity, reason } = input;
        const item = requireItem(itemId);
        const deltas = ADJUSTMENT_DELTAS[type](quantity);
        if (item.onHandQty + (deltas.onHandDelta ?? 0) < 0) {
          throw new AppError('NOT_ENOUGH_STOCK',
            `Only ${item.onHandQty} units are in the store, so ${quantity} cannot be removed. Nothing was saved.`);
        }
        if (item.damagedQty + (deltas.damagedDelta ?? 0) < 0) {
          throw new AppError('NOT_ENOUGH_STOCK',
            `Only ${item.damagedQty} units are marked as damaged. Nothing was saved.`);
        }
        items.insertMovement({
          ...deltas, itemId, type, reason, movedOn: context.today(), operator,
          now: context.timestamp(),
        });
        // Damage resolved here may belong to a customer's incident, so that list follows.
        if (type === 'repair' || type === 'write_off') services.rentals.settleDamage({ itemId, type });
        const after = requireItem(itemId);
        context.audit({
          action: `stock.${type}`, entityType: 'item', entityId: itemId, entityRef: item.code, reason,
          summary: `${STOCK_ADJUSTMENTS[type].label}: ${quantity} ${displayName(item)}`,
          before: pick(item, ['onHandQty', 'damagedQty', 'ownedQty']),
          after: pick(after, ['onHandQty', 'damagedQty', 'ownedQty']),
        });
        return {
          itemId, onHandQty: after.onHandQty, damagedQty: after.damagedQty, ownedQty: after.ownedQty,
          conflicts: services.availability.conflicts({ itemId }),
        };
      });
    },

    setArchived({ id, archived }) {
      return context.write(() => {
        context.requireOperator();
        const item = requireItem(id);
        if (archived === (item.archivedAt !== null)) return { id };
        const now = context.timestamp();
        items.setArchived({ id, archivedAt: archived ? now : null, now });
        context.audit({
          action: archived ? 'item.archived' : 'item.restored', entityType: 'item', entityId: id, entityRef: item.code,
          summary: `${archived ? 'Archived' : 'Restored'} ${displayName(item)}`,
        });
        return { id };
      });
    },

    /** Only a record that was never used may disappear. Everything else is archived. */
    remove({ id }) {
      return context.write(() => {
        context.requireOperator();
        const item = requireItem(id);
        if (items.isReferenced(id)) {
          throw invalidState('This item has stock or booking history, or is in an equipment set, so it can be archived but not deleted.');
        }
        items.remove(id);
        context.audit({
          action: 'item.deleted', entityType: 'item', entityId: id, entityRef: item.code,
          summary: `Deleted the unused item ${displayName(item)}`, before: pick(item, DETAIL_FIELDS),
        });
        return { id };
      });
    },

    lowStock: () => withStock(items.search({ status: 'active' })).filter((item) => item.isLowStock),
  };
  return service;
}
