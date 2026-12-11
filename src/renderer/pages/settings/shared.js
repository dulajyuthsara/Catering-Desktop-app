/**
 * What every settings section shares: a form with one "Save changes" button, Ctrl+S and the same success words.
 * Each section saves on its own (SCREENS 23) and the main process writes the activity entry.
 */
import { button } from '../../components/buttons.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { createForm } from '../../lib/form.js';
import { setSession } from '../../lib/session.js';

/** The page knows the business name, the currency and the preferences from the session, so it is read again after a save. */
export const refreshSession = async () => { setSession(await api.app.bootstrap()); };

/**
 * @param {object} ctx  the page context
 * @param {{title: string, fields: object, layout: Node, submit: (values: object, requestId: string) => Promise<any>,
 *   validate?: (values: object) => object, onSaved?: (result: any) => any}} options
 */
export function sectionForm(ctx, { title, fields, layout, submit, validate, onSaved }) {
  const form = createForm({
    fields, title, summary: true, validate, submit,
    onSaved: async (result) => { toast('Settings saved.'); await onSaved?.(result); },
  });
  const save = button({ label: 'Save changes', variant: 'primary', type: 'submit', title: 'Save changes (Ctrl+S)' });
  form.setButton(save);
  ctx.shortcuts.set('save', () => form.submit());
  const el = h('form', { class: 'settings-form', novalidate: '', onSubmit: (event) => { event.preventDefault(); form.submit(); } },
    form.slot, layout, h('div', { class: 'settings-actions' }, save));
  form.bindKeys(el);
  return { el, form };
}

/** "Label: value" with an action on the right, for facts that change through a dialog. */
export const settingRow = (label, value, ...actions) => h('div', { class: 'setting-row' },
  h('span', null, label), h('span', { class: 'setting-row__value' }, value), h('span', null, ...actions));
