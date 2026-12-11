/**
 * Form behaviour shared by every editor and dialog.
 *
 *   const form = createForm({
 *     fields: { code: textField({...}), rentalPriceCents: moneyField({...}) },   // field name = payload key
 *     title: 'Item',                                    // "Item not saved. Fix 2 things:"
 *     validate: (values) => ({ nameEn: 'Enter a name' }),   // optional extra checks
 *     submit: async (values, requestId) => api.items.create({ requestId, ...values }),
 *     onSaved: (result) => {...},
 *   });
 *
 * - Clicking Save never stays quiet: every problem is shown beside its field, the first one is
 *   focused, and a summary lists them. Nothing the person typed is ever cleared by a refusal.
 * - A refusal from the main process is mapped to the same fields by name.
 * - One request id per attempt, reused if the same input is sent again (so a retry cannot post twice),
 *   and changed when the input changes. The button is busy while saving, so a double click does nothing.
 */
import { banner, focusBanner } from '../components/banner.js';
import { setBusy } from '../components/buttons.js';
import { h } from './dom.js';
import { ApiError, newRequestId } from './api.js';
import { refreshGuard, registerGuard } from './guard.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * @param {{fields: Record<string, any>, submit: (values: object, requestId: string) => Promise<any>,
 *   onSaved?: (result: any) => void, validate?: (values: object) => Record<string, string>|null|undefined,
 *   title?: string, summary?: boolean, busyLabel?: string, onReload?: () => void,
 *   onRefused?: (error: Error) => boolean|void}} options
 *   onRefused sees a refusal first. It returns true when it showed the answer itself (a duplicate, an overpayment).
 */
export function createForm({ fields, submit, onSaved, validate, title = 'Form', summary = false, busyLabel = 'Saving...', onReload, onRefused }) {
  const entries = Object.entries(fields);
  const slot = h('div', { class: 'form-slot' });
  let button = null;
  let busy = false;
  let lastKey = null;
  let requestId = newRequestId();
  let baseline = '';
  let unregister = () => {};

  const values = () => Object.fromEntries(entries.map(([name, field]) => [name, field.get()]));
  const snapshot = () => JSON.stringify(values());
  baseline = snapshot();

  const form = {
    fields, slot, values,
    /** True while the input differs from what was loaded or last saved. */
    isDirty: () => !busy && snapshot() !== baseline,
    /** Tell the form which button saves, so it can show "Saving...". */
    setButton(element) { button = element; },
    /** Registers the unsaved-changes guard for a page. Dialogs use their own Esc prompt but also register for window close. */
    watch() {
      unregister();
      unregister = registerGuard(() => form.isDirty());
      for (const [, field] of entries) field.onChange(refreshGuard);
      return unregister;
    },
    unwatch() { unregister(); },
    /** After loading a record into the form: this is now the clean state. */
    markClean() { baseline = snapshot(); refreshGuard(); },
    clearBanner() { slot.replaceChildren(); },
    showBanner(element, { focus = true } = {}) { slot.replaceChildren(element); if (focus) focusBanner(element); },

    /** Shows every message, focuses the first field with one. Returns true when nothing is wrong. */
    check() {
      slot.replaceChildren();
      const problems = [];
      const extra = validate?.(values()) ?? {};
      for (const [name, field] of entries) {
        const message = field.validate() ?? (extra[name] ? (field.setError(extra[name]), extra[name]) : null);
        if (message) problems.push({ name, message });
      }
      if (problems.length === 0) return true;
      form.reportProblems(problems, `${title} not saved.`);
      return false;
    },

    reportProblems(problems, heading, { focusSummary = false } = {}) {
      const first = fields[problems[0].name];
      if (summary) {
        const list = h('ul', null, problems.map(({ name, message }) => h('li', null,
          h('button', { class: 'link-button', type: 'button', onClick: () => fields[name]?.focus() }, message))));
        const element = banner({ tone: 'danger', title: `${heading} Fix ${plural(problems.length, 'thing')}:`, children: [list] });
        form.showBanner(element, { focus: focusSummary });
      }
      if (!focusSummary) first?.focus();
    },

    /** Clears, checks, then sends. Safe to call twice quickly: the second call is ignored. */
    async submit() {
      if (busy) return false;
      if (!form.check()) return false;
      const current = values();
      const key = JSON.stringify(current);
      if (key !== lastKey) { requestId = newRequestId(); lastKey = key; }
      busy = true;
      if (button) setBusy(button, true, busyLabel);
      let saved = null;
      try {
        const result = await submit(current, requestId);
        busy = false;
        baseline = snapshot();
        lastKey = null;
        requestId = newRequestId();
        refreshGuard();
        saved = { result };
      } catch (error) {
        if (onRefused?.(error) !== true) form.showRefusal(error);
      } finally {
        busy = false;
        if (button?.isConnected) setBusy(button, false);
      }
      if (!saved) return false;
      await onSaved?.(saved.result);
      return true;
    },

    /** A refused save: field messages go beside their fields, the rest into a banner. Input stays. */
    showRefusal(error) {
      if (!(error instanceof ApiError)) {
        form.showBanner(banner({ tone: 'danger', title: 'Not saved.', text: 'Something went wrong. Nothing was changed, so you can try again.' }));
        return;
      }
      const matched = [];
      const unmatched = [];
      for (const [name, message] of Object.entries(error.fields)) {
        if (fields[name]) { fields[name].setError(message); matched.push({ name, message }); } else unmatched.push(message);
      }
      // "Already used" is clearer as the full sentence the main process wrote, beside the one field it is about.
      if (matched.length === 1 && unmatched.length === 0 && matched[0].message.length < 30 && error.message.length < 200) {
        matched[0].message = error.message;
        fields[matched[0].name].setError(error.message);
      }
      if (matched.length > 0 && unmatched.length === 0 && error.isValidation) {
        form.reportProblems(matched, `${title} not saved.`);
        return;
      }
      const text = [error.message, ...unmatched.filter((message) => message !== error.message)].join(' ');
      const action = error.isStale && onReload ? { label: 'Reload', onClick: onReload } : undefined;
      form.showBanner(banner({
        tone: 'danger', title: error.nothingSaved ? 'Not saved.' : undefined, text: `${text}${error.isStale ? ' Your entries are kept.' : ''}`, action,
      }));
      if (matched.length > 0) fields[matched[0].name].focus();
    },

    /** Ctrl+S inside the form saves. Enter in a field submits through the form element. */
    bindKeys(container) {
      container.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        if (event.ctrlKey && event.key.toLowerCase() === 's') { event.preventDefault(); event.stopPropagation(); form.submit(); }
      });
    },
    get busy() { return busy; },
  };
  return form;
}
