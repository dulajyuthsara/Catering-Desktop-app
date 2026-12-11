/**
 * Business details (SCREENS 23, PC-10, PC-11). Printed on every invoice. An invoice cannot be issued without an
 * address, a phone number and terms (Q16), so a banner says so while one is empty.
 */
import { banner } from '../../components/banner.js';
import { button, setBusy } from '../../components/buttons.js';
import { textareaField, textField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h, icon } from '../../lib/dom.js';
import { session } from '../../lib/session.js';
import { refreshSession, sectionForm } from './shared.js';

export function buildBusiness(ctx, data, { reload, notices }) {
  const { business } = data;
  const fields = {
    name: textField({ name: 'name', label: 'Business name', value: business.name, required: 'Business name is missing. Enter the name to print on invoices.', maxLength: 160 }),
    address: textareaField({ name: 'address', label: 'Address', value: business.address, rows: 2, hint: 'Printed on invoices.' }),
    phone: textField({ name: 'phone', label: 'Phone number', value: business.phone, inputMode: 'tel', maxLength: 60, hint: 'Printed on invoices.' }),
    terms: textareaField({ name: 'terms', label: 'Invoice terms and conditions', value: business.terms, rows: 5, hint: 'Printed at the bottom of every invoice.' }),
  };

  const preview = h('span', { class: 'logo-row__preview' }, session.logoUrl ? h('img', { src: session.logoUrl, alt: 'Current logo' }) : icon('image', { size: 28 }));
  const choose = button({ label: business.logoHash ? 'Change logo file' : 'Choose logo file', onClick: async () => {
    notices.clear(); setBusy(choose, true, 'Choosing...');
    try { if (await api.settings.chooseLogo()) { await refreshSession(); toast('Logo saved.'); await reload(); } } catch (error) { notices.refused(error, 'The logo was not changed.'); } finally { setBusy(choose, false); }
  } });
  const remove = business.logoHash ? button({ label: 'Remove logo', variant: 'quiet', onClick: async () => {
    notices.clear();
    try { await api.settings.removeLogo(); await refreshSession(); toast('Logo removed.'); await reload(); } catch (error) { notices.refused(error, 'The logo was not removed.'); }
  } }) : null;
  const logo = h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Logo'),
    h('div', { class: 'logo-row' }, preview, h('div', { class: 'stack stack--tight' }, h('span', { class: 'form-note' }, business.logoHash ? 'Printed at the top of invoices. PNG or JPEG, up to 2 MB.' : 'No logo yet. Invoices show the name only. PNG or JPEG, up to 2 MB.'), h('div', { class: 'row' }, choose, remove))));

  const isIncomplete = [business.address, business.phone, business.terms].includes('');
  return sectionForm(ctx, {
    title: 'Business details', fields,
    layout: h('div', { class: 'stack' },
      ...(isIncomplete ? [banner({ tone: 'warning', text: 'Address, phone and terms are needed before you can issue invoices.' })] : []),
      fields.name.el, logo, fields.address.el, fields.phone.el, fields.terms.el),
    submit: (values) => api.settings.updateBusiness(values),
    onSaved: async () => { await refreshSession(); await reload(); },
  });
}
