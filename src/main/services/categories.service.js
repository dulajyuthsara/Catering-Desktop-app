import { displayName, searchKey } from '../../shared/text.js';
import { invalidState, notFound, staleVersion, validationError } from '../domain/errors.js';
import { createCategoryRepository } from '../repositories/categories.repo.js';

const WORDS = {
  item: { entity: 'item_category', contents: 'items' },
  menu: { entity: 'menu_category', contents: 'food items' },
};

/** Equipment and food categories behave the same way, so one service serves both. */
export function createCategoryService(context, kind) {
  const categories = createCategoryRepository(context, kind);
  const { entity, contents } = WORDS[kind];

  function requireCategory(id) {
    const category = categories.find(id);
    if (!category) throw notFound('This category');
    return category;
  }

  function checkName(input, exceptId) {
    if (categories.findActiveByKey(searchKey(input.nameEn, input.nameSi), exceptId)) {
      throw validationError(`There is already a category called ${displayName(input)}.`, { nameEn: 'Already used' });
    }
  }

  return {
    list: (filter) => categories.list(filter),
    find: (id) => categories.find(id),

    create(input) {
      return context.once(`${entity}.create`, input, () => {
        context.requireOperator();
        checkName(input);
        const { requestId: _requestId, ...details } = input;
        const id = categories.insert({
          ...details, searchKey: searchKey(input.nameEn, input.nameSi), now: context.timestamp(),
        });
        context.audit({
          action: 'category.created', entityType: entity, entityId: id, entityRef: displayName(input),
          summary: `Added the category ${displayName(input)}`,
        });
        return { id };
      });
    },

    update(input) {
      return context.write(() => {
        context.requireOperator();
        const before = requireCategory(input.id);
        checkName(input, input.id);
        const changes = categories.update({
          ...input, searchKey: searchKey(input.nameEn, input.nameSi), now: context.timestamp(),
        });
        if (changes !== 1) throw staleVersion('This category');
        context.audit({
          action: 'category.updated', entityType: entity, entityId: input.id, entityRef: displayName(input),
          summary: `Changed the category ${displayName(input)}`,
          before: { nameEn: before.nameEn, nameSi: before.nameSi, description: before.description },
          after: { nameEn: input.nameEn, nameSi: input.nameSi, description: input.description },
        });
        return { id: input.id };
      });
    },

    setArchived({ id, archived }) {
      return context.write(() => {
        context.requireOperator();
        const category = requireCategory(id);
        if (archived && category.activeCount > 0) {
          throw invalidState(`${category.activeCount} ${contents} still use this category. Move or archive them first.`);
        }
        if (!archived) checkName(category, id);
        const now = context.timestamp();
        categories.setArchived({ id, archivedAt: archived ? now : null, now });
        context.audit({
          action: archived ? 'category.archived' : 'category.restored',
          entityType: entity, entityId: id, entityRef: displayName(category),
          summary: `${archived ? 'Archived' : 'Restored'} the category ${displayName(category)}`,
        });
        return { id };
      });
    },

    remove({ id }) {
      return context.write(() => {
        context.requireOperator();
        const category = requireCategory(id);
        if (category.usedCount > 0) {
          throw invalidState(`This category has ${category.usedCount} ${contents}, so it can be archived but not deleted.`);
        }
        categories.remove(id);
        context.audit({
          action: 'category.deleted', entityType: entity, entityId: id, entityRef: displayName(category),
          summary: `Deleted the unused category ${displayName(category)}`,
        });
        return { id };
      });
    },
  };
}
