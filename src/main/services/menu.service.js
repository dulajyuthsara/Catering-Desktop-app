import { multiplyCents } from '../../shared/money.js';
import { displayName, searchKey } from '../../shared/text.js';
import { invalidState, notFound, staleVersion, validationError } from '../domain/errors.js';
import { estimate, priceMenu } from '../domain/pricing.js';
import { createMenuRepository } from '../repositories/menu.repo.js';
import { pageArray } from '../repositories/query.js';

const SORTS = {
  name: (item) => displayName(item).toLowerCase(),
  code: (item) => item.code.toLowerCase(),
  category: (item) => (item.categoryNameEn || item.categoryNameSi).toLowerCase(),
  price: (item) => item.sellingPriceCents,
  cost: (item) => item.costCents,
  margin: (item) => item.marginPercent,
};

const DETAIL_FIELDS = [
  'code', 'nameEn', 'nameSi', 'categoryId', 'description', 'servingUnit', 'sellingPriceCents', 'costCents', 'notes',
];
const TEMPLATE_FIELDS = ['name', 'servings', 'agreedPriceCents', 'notes'];
const pick = (record, fields) => Object.fromEntries(fields.map((field) => [field, record[field]]));

/** PC-08: an item without a cost has nothing to compare, so it stays last in both directions. */
function sortRows(rows, key, direction) {
  const sign = direction === 'desc' ? -1 : 1;
  return rows.toSorted((a, b) => {
    const [x, y] = [key(a), key(b)];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return sign * (x < y ? -1 : x > y ? 1 : 0);
  });
}

/**
 * The food menu (Q7, Q17, Q31). Cost and margin are estimates for staff. They are never
 * an expense (F-10) and never on a customer document (F-13).
 */
export function createMenuItemService(context, services) {
  const menu = createMenuRepository(context);

  function requireItem(id) {
    const item = menu.findItem(id);
    if (!item) throw notFound('This food item');
    return item;
  }

  /** Profit, margin and markup of one serving. All null while the cost is not set (PC-08). */
  const withEstimate = (item) => ({
    ...item, ...estimate(item.sellingPriceCents, item.costCents ?? 0, item.costCents !== null),
  });

  function checkDetails(input, existing = null) {
    const category = services.menuCategories.find(input.categoryId);
    if (!category) throw validationError('Choose a category.', { categoryId: 'Choose a category' });
    if (category.archivedAt && existing?.categoryId !== input.categoryId) {
      throw validationError('This category is archived. Choose another one.', { categoryId: 'This category is archived' });
    }
    const sameCode = menu.findItemByCode(input.code);
    if (sameCode && sameCode.id !== existing?.id) {
      throw validationError(`The code ${input.code} is already used by another food item.`, { code: 'Already used' });
    }
  }

  return {
    list(filter = {}) {
      const { sort, direction } = filter;
      let rows = menu.searchItems(filter).map(withEstimate);
      if (Object.hasOwn(SORTS, sort ?? '')) rows = sortRows(rows, SORTS[sort], direction);
      return pageArray(rows, filter);
    },

    /** Food items to put on a plate. */
    pick: ({ search = '', limit = 30 } = {}) => menu.searchItems({ search, status: 'active' })
      .slice(0, limit).map(withEstimate),

    get(id) {
      return context.read(() => {
        const item = requireItem(id);
        const bookingCount = menu.bookingCount(id);
        const templates = menu.templatesUsing(id);
        return { ...withEstimate(item), bookingCount, templates, canDelete: bookingCount === 0 && templates.length === 0 };
      });
    },

    /**
     * The records a booking copies its names, prices and costs from (F-05). Archived items
     * are included, because a booking that already has one may keep it. The booking decides.
     */
    requireForBooking(ids) {
      return context.read(() => new Map([...ids].map((id) => [id, requireItem(id)])));
    },

    suggestCode() {
      const numbers = menu.searchItems({ status: 'all' })
        .map((item) => /^FD-(\d+)$/i.exec(item.code)).filter(Boolean).map((match) => Number(match[1]));
      return `FD-${String(Math.max(0, ...numbers) + 1).padStart(3, '0')}`;
    },

    create(input) {
      return context.once('menuItems.create', input, () => {
        context.requireOperator();
        checkDetails(input);
        const id = menu.insertItem({
          ...pick(input, DETAIL_FIELDS), searchKey: searchKey(input.code, input.nameEn, input.nameSi),
          now: context.timestamp(),
        });
        context.audit({
          action: 'menu_item.created', entityType: 'menu_item', entityId: id, entityRef: input.code,
          summary: `Added ${displayName(input)} to the food menu`, after: pick(input, DETAIL_FIELDS),
        });
        return { id };
      });
    },

    update(input) {
      return context.write(() => {
        context.requireOperator();
        const before = requireItem(input.id);
        checkDetails(input, before);
        const changes = menu.updateItem({
          ...pick(input, DETAIL_FIELDS), id: input.id, version: input.version,
          searchKey: searchKey(input.code, input.nameEn, input.nameSi), now: context.timestamp(),
        });
        if (changes !== 1) throw staleVersion('This food item');
        // F-05: bookings keep their own copy of the names, price and cost.
        context.audit({
          action: 'menu_item.updated', entityType: 'menu_item', entityId: input.id, entityRef: input.code,
          summary: `Changed ${displayName(input)} on the food menu`,
          before: pick(before, DETAIL_FIELDS), after: pick(input, DETAIL_FIELDS),
        });
        return { id: input.id };
      });
    },

    setArchived({ id, archived }) {
      return context.write(() => {
        context.requireOperator();
        const item = requireItem(id);
        if (archived === (item.archivedAt !== null)) return { id };
        const now = context.timestamp();
        menu.setItemArchived({ id, archivedAt: archived ? now : null, now });
        context.audit({
          action: archived ? 'menu_item.archived' : 'menu_item.restored',
          entityType: 'menu_item', entityId: id, entityRef: item.code,
          summary: `${archived ? 'Archived' : 'Restored'} ${displayName(item)} on the food menu`,
        });
        return { id };
      });
    },

    /** Only a record that was never used may disappear. Everything else is archived. */
    remove({ id }) {
      return context.write(() => {
        context.requireOperator();
        const item = requireItem(id);
        if (menu.bookingCount(id) > 0) {
          throw invalidState('This food item is used in bookings, so it can be archived but not deleted.');
        }
        if (menu.templatesUsing(id).length > 0) {
          throw invalidState('This food item is on a saved plate, so it can be archived but not deleted.');
        }
        menu.removeItem(id);
        context.audit({
          action: 'menu_item.deleted', entityType: 'menu_item', entityId: id, entityRef: item.code,
          summary: `Deleted the unused food item ${displayName(item)}`, before: pick(item, DETAIL_FIELDS),
        });
        return { id };
      });
    },
  };
}

/**
 * The plate calculator and saved plates (Q31). Everything uses the prices and costs on the
 * food menu now. A saved plate is copied into a booking and never linked to it, so it holds
 * no prices of its own except the one staff agreed (PC-07).
 */
export function createCostingService(context) {
  const menu = createMenuRepository(context);

  function requireTemplate(id) {
    const template = menu.findTemplate(id);
    if (!template) throw notFound('This saved plate');
    return template;
  }

  /** The food items of a new or changed plate. Field names match the rows of the form. */
  function checkPlate(items) {
    const seen = new Set();
    return items.map(({ menuItemId, portions }, index) => {
      const refuse = (message, hint) => validationError(message, { [`items.${index}.menuItemId`]: hint });
      const item = menu.findItem(menuItemId);
      if (!item) {
        throw refuse('A food item on this plate could not be found. Remove it and choose another one.', 'Could not be found');
      }
      if (seen.has(menuItemId)) {
        throw refuse(`${displayName(item)} is on this plate twice. Keep one and change its portions.`, 'Already on this plate');
      }
      if (item.archivedAt) {
        throw refuse(`${displayName(item)} is archived. Remove it from the plate, or restore it on the food menu first.`,
          'This food item is archived');
      }
      seen.add(menuItemId);
      return { item, portions };
    });
  }

  const storedPlate = (templateId) => menu.templateItems(templateId)
    .map(({ menuItemId, portions }) => ({ item: menu.findItem(menuItemId), portions }));

  function calculatePlate({ servings, agreedPriceCents }, plate) {
    const lines = plate.map(({ item, portions }) => ({
      menuItemId: item.id, ...pick(item, ['code', 'nameEn', 'nameSi', 'servingUnit', 'archivedAt']),
      portions, unitPriceCents: item.sellingPriceCents, unitCostCents: item.costCents,
    }));
    try {
      return {
        servings,
        agreedPriceCents,
        ...priceMenu({ servings, agreedPriceCents, items: lines }),
        lines: lines.map((line) => ({
          ...line,
          linePriceCents: multiplyCents(line.unitPriceCents, line.portions),
          // PC-08: not set stays not set. It is never shown as a cost of zero.
          lineCostCents: line.unitCostCents === null ? null : multiplyCents(line.unitCostCents, line.portions),
        })),
      };
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      // The money module refuses what it cannot hold exactly. A typing mistake is the likely cause.
      throw validationError('The total for this plate is too large. Check the prices, the portions and the number of plates.');
    }
  }

  const plateForAudit = (details, plate) => ({
    ...pick(details, TEMPLATE_FIELDS), items: plate.map(({ item, portions }) => ({ code: item.code, portions })),
  });

  return {
    /** Saves nothing. F-10: an estimate is never posted anywhere. */
    calculate: (input) => context.read(() => calculatePlate(input, checkPlate(input.items))),

    listTemplates: (filter) => menu.listTemplates(filter),

    /** A food item archived since then still shows here, marked, so staff can replace it. */
    getTemplate(id) {
      return context.read(() => {
        const template = requireTemplate(id);
        return { ...template, calculation: calculatePlate(template, storedPlate(id)) };
      });
    },

    saveTemplate(input) {
      return context.once('costing.saveTemplate', input, () => {
        context.requireOperator();
        const plate = checkPlate(input.items);
        calculatePlate(input, plate); // Refuses a plate that could not be opened again.
        const id = menu.insertTemplate({ ...pick(input, TEMPLATE_FIELDS), now: context.timestamp() });
        menu.replaceTemplateItems(id, input.items);
        context.audit({
          action: 'menu_template.created', entityType: 'menu_template', entityId: id, entityRef: input.name,
          summary: `Saved the plate ${input.name}`, after: plateForAudit(input, plate),
        });
        return { id };
      });
    },

    updateTemplate(input) {
      return context.write(() => {
        context.requireOperator();
        const before = plateForAudit(requireTemplate(input.id), storedPlate(input.id));
        const plate = checkPlate(input.items);
        calculatePlate(input, plate);
        const changes = menu.updateTemplate({
          ...pick(input, TEMPLATE_FIELDS), id: input.id, version: input.version, now: context.timestamp(),
        });
        if (changes !== 1) throw staleVersion('This saved plate');
        menu.replaceTemplateItems(input.id, input.items);
        context.audit({
          action: 'menu_template.updated', entityType: 'menu_template', entityId: input.id, entityRef: input.name,
          summary: `Changed the saved plate ${input.name}`, before, after: plateForAudit(input, plate),
        });
        return { id: input.id };
      });
    },

    setTemplateArchived({ id, archived }) {
      return context.write(() => {
        context.requireOperator();
        const template = requireTemplate(id);
        if (archived === (template.archivedAt !== null)) return { id };
        const now = context.timestamp();
        menu.setTemplateArchived({ id, archivedAt: archived ? now : null, now });
        context.audit({
          action: archived ? 'menu_template.archived' : 'menu_template.restored',
          entityType: 'menu_template', entityId: id, entityRef: template.name,
          summary: `${archived ? 'Archived' : 'Restored'} the saved plate ${template.name}`,
        });
        return { id };
      });
    },
  };
}
