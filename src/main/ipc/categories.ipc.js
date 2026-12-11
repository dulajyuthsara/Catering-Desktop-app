import { LIMITS } from '../../shared/constants.js';
import { archiveInput, byId, id, names, optionalText, requestId, requireName, strict, version, z } from './fields.js';

const details = { ...names, description: optionalText(LIMITS.reason) };

function registerKind({ define }, module, categories) {
  define(`${module}:list`, strict({ includeArchived: z.boolean().default(false) }).default({ includeArchived: false }),
    (input) => categories.list(input));
  define(`${module}:create`, requireName(strict({ requestId, ...details })), (input) => categories.create(input));
  define(`${module}:update`, requireName(strict({ id, version, ...details })), (input) => categories.update(input));
  define(`${module}:setArchived`, archiveInput, (input) => categories.setArchived(input));
  define(`${module}:remove`, byId, (input) => categories.remove(input));
}

export function registerCategories(registry, services) {
  registerKind(registry, 'itemCategories', services.itemCategories);
  registerKind(registry, 'menuCategories', services.menuCategories);
}
