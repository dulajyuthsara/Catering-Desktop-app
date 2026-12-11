import { LIMITS } from '../../shared/constants.js';
import {
  archiveInput, byId, id, line, money, names, nothing, optionalText, paging, quantity, requestId, requireName,
  search, strict, version, z,
} from './fields.js';

const details = {
  code: line('Enter a code', 40),
  ...names,
  categoryId: z.int('Choose a category').positive('Choose a category'),
  description: optionalText(LIMITS.notes),
  servingUnit: line('Say what one serving is, such as 1 portion', 40),
  sellingPriceCents: money,
  // PC-08: null means "not set". It must be sent, so that an update cannot clear a cost by accident.
  costCents: money.nullable(),
  notes: optionalText(LIMITS.notes),
};

const plate = {
  servings: quantity,
  agreedPriceCents: money.nullable(),
  items: z.array(strict({ menuItemId: z.int('Choose a food item').positive('Choose a food item'), portions: quantity }))
    .min(1, 'Add at least one food item').max(LIMITS.lines, `Use ${LIMITS.lines} food items or fewer`),
};
const template = { name: line('Enter a name for this plate', LIMITS.name), notes: optionalText(LIMITS.notes), ...plate };

export function registerMenu({ define }, { menuItems, costing }) {
  define('menuItems:list', strict({
    ...paging,
    search,
    categoryId: id.nullable().default(null),
    status: z.enum(['active', 'archived', 'all']).default('active'),
    cost: z.enum(['all', 'missing']).default('all'),
  }), (input) => menuItems.list(input));
  define('menuItems:pick', strict({ search, limit: z.int().min(1).max(100).default(30) }), (input) => menuItems.pick(input));
  define('menuItems:get', byId, ({ id: itemId }) => menuItems.get(itemId));
  define('menuItems:suggestCode', nothing, () => menuItems.suggestCode());
  define('menuItems:create', requireName(strict({ requestId, ...details })), (input) => menuItems.create(input));
  define('menuItems:update', requireName(strict({ id, version, ...details })), (input) => menuItems.update(input));
  define('menuItems:setArchived', archiveInput, (input) => menuItems.setArchived(input));
  define('menuItems:remove', byId, (input) => menuItems.remove(input));

  define('costing:calculate', strict(plate), (input) => costing.calculate(input));
  define('costing:listTemplates', strict({ includeArchived: z.boolean().default(false) }).default({ includeArchived: false }),
    (input) => costing.listTemplates(input));
  define('costing:getTemplate', byId, ({ id: templateId }) => costing.getTemplate(templateId));
  define('costing:saveTemplate', strict({ requestId, ...template }), (input) => costing.saveTemplate(input));
  define('costing:updateTemplate', strict({ id, version, ...template }), (input) => costing.updateTemplate(input));
  define('costing:setTemplateArchived', archiveInput, (input) => costing.setTemplateArchived(input));
}
