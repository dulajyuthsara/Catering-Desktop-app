/**
 * "Save this plate": a name and optional notes. The plate keeps no prices except an agreed one (PC-07), so a later
 * change on the Food menu shows up the next time it is opened. Saving never touches a booking (F-05).
 */
import { textareaField, textField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { openFormDialog } from '../payments/dialogs.js';

/** @param {{template?: object|null, plate: {servings: number, agreedPriceCents: number|null, items: object[]}, onSaved: (id: number) => void}} options */
export function openSavePlateDialog({ template = null, plate, onSaved }) {
  const fields = {
    name: textField({ name: 'name', label: 'Plate name', value: template?.name ?? '', placeholder: 'For example: Wedding lunch plate', required: 'Plate name is missing. Give it a short name.', maxLength: 160 }),
    notes: textareaField({ name: 'notes', label: 'Notes', value: template?.notes ?? '', optional: true, rows: 2, maxLength: 2000 }),
  };
  return openFormDialog({
    title: template ? 'Save changes to this plate' : 'Save this plate', size: 'sm', fields, saveLabel: template ? 'Save changes' : 'Save plate',
    intro: [h('p', { class: 'form-note' }, 'Saved plates can be added to bookings. Bookings already made are not changed.')],
    submit: async (values, requestId) => {
      const body = { ...values, ...plate };
      const result = template
        ? await api.costing.updateTemplate({ id: template.id, version: template.version, ...body })
        : await api.costing.saveTemplate({ requestId, ...body });
      toast(`Plate ${values.name} saved.`);
      return result;
    },
    onSaved: ({ id }) => onSaved(id),
  });
}
