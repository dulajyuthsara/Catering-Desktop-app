/**
 * Settings (SCREENS 23): sections on the left, one form at a time on the right. The section is in the address
 * (#/settings?tab=staff). Each section saves on its own.
 */
import { noticeSlot } from '../../components/notices.js';
import { errorState, skeleton } from '../../components/states.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { buildBackupSettings } from './backup-settings.js';
import { buildBusiness } from './business.js';
import { buildInvoices } from './invoices.js';
import { buildPrinting, buildReminders, buildStock } from './preferences.js';
import { buildStaff } from './staff.js';

const SECTIONS = [
  { id: 'business', label: 'Business', build: buildBusiness },
  { id: 'invoices', label: 'Invoices', build: buildInvoices },
  { id: 'reminders', label: 'Reminders', build: buildReminders },
  { id: 'stock', label: 'Stock', build: buildStock },
  { id: 'backup', label: 'Backup', build: buildBackupSettings },
  { id: 'staff', label: 'Staff and sign-in', build: buildStaff },
  { id: 'printing', label: 'Printing', build: buildPrinting },
];

async function mountSettings(ctx) {
  const section = SECTIONS.find((entry) => entry.id === ctx.query.tab) ?? SECTIONS[0];
  ctx.setHeader({ title: 'Settings', breadcrumbs: [{ label: 'Settings' }, { label: section.label }] });

  const notices = noticeSlot();
  const body = h('div');
  const nav = h('nav', { class: 'settings-nav', 'aria-label': 'Settings sections' }, SECTIONS.map((entry) => h('a', {
    href: `#/settings?tab=${entry.id}`, 'aria-current': entry.id === section.id ? 'page' : undefined,
    onClick: (event) => { event.preventDefault(); ctx.navigate(`/settings?tab=${entry.id}`); },
  }, entry.label)));
  ctx.main.replaceChildren(h('div', { class: 'settings-layout' }, nav, h('div', { class: 'stack' }, notices.el, h('h2', { class: 'panel__title' }, section.label), body)));
  body.replaceChildren(skeleton({ rows: 4, label: 'Loading settings' }));

  /**
   * Draws the section again from what is really saved. A logo or a folder is saved at once, in the middle of other typing,
   * so input that is not saved yet moves to the new form.
   */
  let form = null;
  ctx.guard(() => form?.isDirty() ?? false);
  async function load() {
    try {
      const data = await api.settings.get();
      const built = await section.build(ctx, data, { reload: load, notices });
      if (!ctx.isCurrent()) return;
      if (form?.isDirty()) for (const [name, value] of Object.entries(form.values())) built.form.fields[name].set(value);
      form = built.form ?? null;
      body.replaceChildren(built.el);
    } catch (error) {
      if (ctx.isCurrent()) body.replaceChildren(errorState({ title: 'Could not load settings', message: `${messageOf(error)} Your data is safe.`, details: detailsOf(error), onRetry: load }));
    }
  }
  await load();
}

export const routes = [{ path: '/settings', title: 'Settings', mount: mountSettings }];
