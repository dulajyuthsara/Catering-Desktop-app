import { LIMITS } from '../../shared/constants.js';
import {
  archiveInput, byId, id, line, money, optionalLine, optionalText, quantity, requestId, search, strict, version, z,
} from './fields.js';

/** ADR 0011, PC-32: a set is a name, the owner's price, and the rental items in one set. */
const details = {
  nameEn: line('Enter a name for this set', LIMITS.name),
  nameSi: optionalLine(LIMITS.name),
  priceCents: money,
  notes: optionalText(LIMITS.notes),
  items: z.array(strict({ itemId: z.int('Choose a rental item').positive('Choose a rental item'), quantity }))
    .min(1, 'Add at least one rental item').max(LIMITS.lines, `Use ${LIMITS.lines} items or fewer`),
};

export function registerEquipmentSets({ define }, { equipmentSets }) {
  define('equipmentSets:list', strict({ search, status: z.enum(['active', 'archived', 'all']).default('active') }).default({}),
    (input) => equipmentSets.list(input));
  define('equipmentSets:pick', strict({ search, limit: z.int().min(1).max(100).default(30) }), (input) => equipmentSets.pick(input));
  define('equipmentSets:get', byId, ({ id: setId }) => equipmentSets.get(setId));
  define('equipmentSets:create', strict({ requestId, ...details }), (input) => equipmentSets.create(input));
  define('equipmentSets:update', strict({ id, version, ...details }), (input) => equipmentSets.update(input));
  define('equipmentSets:setArchived', archiveInput, (input) => equipmentSets.setArchived(input));
}
