/**
 * Add customer / Edit customer, with the check for a likely duplicate. Families and companies share
 * telephone numbers, so a match is only a question: staff open that customer or save anyway.
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { textareaField, textField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { createForm } from '../../lib/form.js';

class DuplicateFound extends Error {
  constructor(found) { super('A similar customer exists'); this.found = found; }
}

/**
 * @param {{customer?: object, name?: string, onSaved: (customer: {id: number, name: string}) => void,
 *   onOpenExisting: (customer: object) => void, existingLabel?: (customer: object) => string}} options
 *   `customer` present means Edit. `name` fills the name typed in a picker.
 */
export function openCustomerDialog({ customer = null, name = '', onSaved, onOpenExisting, existingLabel = (found) => `Open ${found.name}` }) {
  const text = (key, label, options = {}) => textField({ name: key, label, value: customer?.[key] ?? '', ...options });
  const fields = {
    name: text('name', 'Name', { value: customer?.name ?? name, required: "Name is missing. Enter the customer's name.", maxLength: 160 }),
    phone: text('phone', 'Phone', { required: 'Phone number is missing. Enter a number the customer can be reached on.', inputMode: 'tel', maxLength: 30 }),
    phoneAlt: text('phoneAlt', 'Second phone', { optional: true, inputMode: 'tel', maxLength: 30 }),
    email: text('email', 'Email', { optional: true, inputMode: 'email', maxLength: 160 }),
    address: textareaField({ name: 'address', label: 'Address', value: customer?.address ?? '', optional: true, rows: 2, maxLength: 400, hint: 'Printed on invoices.' }),
    notes: textareaField({ name: 'notes', label: 'Internal notes', value: customer?.notes ?? '', optional: true, rows: 2, maxLength: 2000, hint: 'For staff only. Never printed.' }),
  };
  let accepted = '';
  const identity = (values) => JSON.stringify([values.name, values.phone, values.phoneAlt]);

  function askAboutDuplicate(found) {
    const [first] = found;
    form.showBanner(banner({
      tone: 'warning', title: 'This may be a customer you already have:',
      children: [
        h('ul', null, found.map((entry) => h('li', null, `${entry.name} (${entry.ref}), ${entry.phone}${entry.archivedAt ? ', archived' : ''}`))),
        h('p', null, 'Save anyway if this is a different person. Nothing is saved yet.'),
        h('div', { class: 'row' },
          button({ label: existingLabel(first), size: 'sm', onClick: () => { form.unwatch(); dialog.close(); onOpenExisting(first); } }),
          button({ label: 'Save anyway', size: 'sm', variant: 'primary', onClick: () => { accepted = identity(form.values()); form.submit(); } })),
      ],
    }));
  }

  const form = createForm({
    fields, title: 'Customer',
    onReload: async () => {
      const fresh = await api.customers.get({ id: customer.id });
      form.unwatch();
      dialog.close();
      openCustomerDialog({ customer: fresh, onSaved, onOpenExisting });
    },
    submit: async (values, requestId) => {
      const changed = !customer || identity(values) !== identity(customer);
      if (changed && accepted !== identity(values)) {
        const found = await api.customers.similar({
          name: values.name, phone: values.phone, phoneAlt: values.phoneAlt, ...(customer ? { exceptId: customer.id } : {}),
        });
        if (found.length > 0) throw new DuplicateFound(found);
      }
      const saved = customer
        ? await api.customers.update({ id: customer.id, version: customer.version, ...values })
        : await api.customers.create({ requestId, ...values });
      return { ...values, ...saved };
    },
    onRefused: (error) => {
      if (!(error instanceof DuplicateFound)) return false;
      askAboutDuplicate(error.found);
      return true;
    },
    onSaved: (result) => {
      toast(`${result.name.trim()} saved.`);
      form.unwatch();
      dialog.close();
      onSaved?.(result);
    },
  });

  const save = button({ label: 'Save customer', variant: 'primary', type: 'submit' });
  form.setButton(save);
  const dialog = openDialog({
    title: customer ? 'Edit customer' : 'Add customer', size: 'md', onSubmit: () => form.submit(), dirty: () => form.isDirty(),
    body: [
      form.slot,
      h('div', { class: 'form-grid' },
        h('div', { class: 'full' }, fields.name.el), fields.phone.el, fields.phoneAlt.el,
        h('div', { class: 'full' }, fields.address.el), h('div', { class: 'full' }, fields.email.el), h('div', { class: 'full' }, fields.notes.el)),
    ],
    footer: [button({ label: 'Close', onClick: () => dialog.requestClose() }), save],
  });
  form.bindKeys(dialog.element);
  form.watch();
  dialog.closed.then(() => form.unwatch());
  return dialog;
}
