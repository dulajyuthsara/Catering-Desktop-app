import { LIMITS } from '../../shared/constants.js';
import {
  archiveInput, byId, id, line, optionalLine, optionalText, paging, requestId, search, strict, version, z,
} from './fields.js';

const phone = optionalLine(LIMITS.phone).refine(
  (value) => value === '' || (value.replace(/\D/g, '').length >= 7 && /^[\d\s+()/-]+$/.test(value)),
  'Enter a phone number with digits, such as 077 123 4567',
);

const details = {
  name: line("Enter the customer's name", LIMITS.name),
  phone: phone.refine((value) => value !== '', 'Enter a number the customer can be reached on'),
  phoneAlt: phone,
  address: optionalText(LIMITS.address),
  email: optionalLine(LIMITS.email).refine(
    (value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Enter an email address such as name@example.com',
  ),
  notes: optionalText(LIMITS.notes),
};

export function registerCustomers({ define }, { customers }) {
  define('customers:list', strict({
    ...paging, search,
    status: z.enum(['active', 'archived', 'all']).default('active'),
    owes: z.boolean().default(false),
    hasEquipment: z.boolean().default(false),
  }), (input) => customers.list(input));
  define('customers:pick', strict({ search, limit: z.int().min(1).max(50).default(8) }), (input) => customers.pick(input));
  define('customers:get', byId, ({ id: customerId }) => customers.get(customerId));
  define('customers:similar', strict({
    name: optionalLine(LIMITS.name), phone: optionalLine(LIMITS.phone), phoneAlt: optionalLine(LIMITS.phone),
    exceptId: id.optional(),
  }), (input) => customers.similar(input));
  define('customers:create', strict({ requestId, ...details }), (input) => customers.create(input));
  define('customers:update', strict({ id, version, ...details }), (input) => customers.update(input));
  define('customers:setArchived', archiveInput, (input) => customers.setArchived(input));
  define('customers:remove', byId, (input) => customers.remove(input));
}
