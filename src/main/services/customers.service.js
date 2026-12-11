import { phoneKey, searchKey } from '../../shared/text.js';
import { invalidState, notFound, staleVersion } from '../domain/errors.js';
import { createCustomerRepository } from '../repositories/customers.repo.js';

const FIELDS = ['name', 'phone', 'phoneAlt', 'address', 'email', 'notes'];
const pick = (record) => Object.fromEntries(FIELDS.map((field) => [field, record[field]]));

const keysOf = (ref, input) => ({
  searchKey: searchKey(ref, input.name),
  nameKey: searchKey(input.name),
  phoneKey: [phoneKey(input.phone), phoneKey(input.phoneAlt)].filter(Boolean).join(' '),
});

export function createCustomerService(context) {
  const customers = createCustomerRepository(context);

  function requireCustomer(id) {
    const customer = customers.find(id);
    if (!customer) throw notFound('This customer');
    return customer;
  }

  return {
    find: (id) => customers.find(id),
    list: (filter) => customers.list(filter),
    pick: ({ search = '', limit = 8 }) => customers.pick({ search, limit }),

    get: (id) => context.read(() => {
      const customer = customers.findWithTotals(id);
      if (!customer) throw notFound('This customer');
      return { ...customer, canDelete: !customers.hasBookings(id) };
    }),

    /**
     * Likely duplicates. Families and companies share numbers, so this only warns and
     * staff decide whether it is the same person.
     */
    similar: ({ name, phone, phoneAlt, exceptId = 0 }) => customers.similar({
      nameKey: searchKey(name),
      phoneKeys: [phoneKey(phone), phoneKey(phoneAlt)].filter((key) => key.length >= 7),
      exceptId,
    }),

    create(input) {
      return context.once('customers.create', input, () => {
        context.requireOperator();
        const { text: ref } = context.nextNumber('customer');
        const id = customers.insert({ ...pick(input), ref, ...keysOf(ref, input), now: context.timestamp() });
        // Contact details stay in the customer record and out of the log.
        context.audit({
          action: 'customer.created', entityType: 'customer', entityId: id, entityRef: ref, summary: `Added ${input.name}`,
        });
        return { id, ref };
      });
    },

    update(input) {
      return context.write(() => {
        context.requireOperator();
        const before = requireCustomer(input.id);
        const changes = customers.update({
          ...pick(input), id: input.id, version: input.version, ...keysOf(before.ref, input), now: context.timestamp(),
        });
        if (changes !== 1) throw staleVersion('This customer');
        context.audit({
          action: 'customer.updated', entityType: 'customer', entityId: input.id, entityRef: before.ref,
          summary: `Changed ${input.name}`,
          after: { changedFields: FIELDS.filter((field) => before[field] !== input[field]) },
        });
        return { id: input.id };
      });
    },

    setArchived({ id, archived }) {
      return context.write(() => {
        context.requireOperator();
        const customer = requireCustomer(id);
        if (archived === (customer.archivedAt !== null)) return { id };
        if (archived && customers.openBookings(id) > 0) {
          throw invalidState('This customer has an open booking, equipment or a balance, so the record cannot be archived yet.');
        }
        const now = context.timestamp();
        customers.setArchived({ id, archivedAt: archived ? now : null, now });
        context.audit({
          action: archived ? 'customer.archived' : 'customer.restored', entityType: 'customer', entityId: id,
          entityRef: customer.ref, summary: `${archived ? 'Archived' : 'Restored'} ${customer.name}`,
        });
        return { id };
      });
    },

    remove({ id }) {
      return context.write(() => {
        context.requireOperator();
        const customer = requireCustomer(id);
        if (customers.hasBookings(id)) {
          throw invalidState('This customer has bookings, so the record can be archived but not deleted.');
        }
        customers.remove(id);
        context.audit({
          action: 'customer.deleted', entityType: 'customer', entityId: id, entityRef: customer.ref,
          summary: `Deleted the unused customer ${customer.ref}`,
        });
        return { id };
      });
    },
  };
}
