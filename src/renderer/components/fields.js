/**
 * Form fields. Every field is an object with the same small interface, so forms treat them alike:
 *
 *   { name, el, input, get(), set(value), setError(message|null), validate() -> message|null,
 *     focus(), onChange(fn) -> stop, hasError() }
 *
 * Labels sit above the control, units are visible, "(optional)" is written after the label of
 * optional fields, and an error replaces the hint beside the field and says how to fix it.
 * Nothing here calculates: money and quantities are parsed and formatted, never added or multiplied.
 */
import { formatDate } from '/shared/dates.js';
import { formatAmount } from '/shared/money.js';
import { debounce, h, icon, uid } from '../lib/dom.js';
import { parseDateInput, parseQuantity, readMoney } from '../lib/parse.js';
import { session } from '../lib/session.js';
import { iconButton } from './buttons.js';
import { openDatePicker } from './datepicker.js';

/** The common frame: label, control, hint, error. `check` returns a message or null. */
function createField({ name, label, hint, optional = false, control, input, get, set, check = () => null, group = false, className = '', listenTo = input }) {
  const id = uid('field');
  const hintEl = hint ? h('span', { class: 'field__hint', id: `${id}-hint` }, hint) : null;
  const errorText = h('span', { class: 'field__error-text' });
  const errorEl = h('span', { class: 'field__error', id: `${id}-error`, 'aria-live': 'polite' }, icon('circle-alert'), errorText);
  const labelContent = [label, optional ? h('span', { class: 'field__optional' }, ' (optional)') : null];
  const labelEl = group
    ? h('legend', null, ...labelContent)
    : h('label', { class: 'field__label', for: id }, ...labelContent);
  const el = h(group ? 'fieldset' : 'div', { class: ['field', className], 'data-field': name }, labelEl, control, hintEl, errorEl);
  const target = group ? el : input;
  if (!group) input.id = id;
  target.setAttribute('aria-describedby', [hint ? `${id}-hint` : '', `${id}-error`].filter(Boolean).join(' '));

  const listeners = new Set();
  let touched = false;
  let hasError = false;

  const field = {
    name, el, input, get, set,
    setError(message) {
      hasError = Boolean(message);
      errorText.textContent = message ?? '';
      el.classList.toggle('field--error', hasError);
      if (hasError) target.setAttribute('aria-invalid', 'true'); else target.removeAttribute('aria-invalid');
    },
    validate() {
      const message = check(get());
      field.setError(message);
      return message;
    },
    focus() { (input ?? el).focus(); },
    hasError: () => hasError,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Setting a value from code never counts as typing. */
    reset(value) { set(value); touched = false; field.setError(null); },
  };

  const changed = () => {
    touched = true;
    if (hasError) field.validate(); // a shown error clears as soon as the fix is typed
    for (const fn of listeners) fn(field);
  };
  listenTo.addEventListener('input', changed);
  listenTo.addEventListener('change', changed);
  listenTo.addEventListener('focusout', (event) => {
    if (touched && !el.contains(event.relatedTarget)) field.validate();
  });
  return field;
}

const requiredCheck = (message) => (value) => (value === '' || value === null || value === undefined || (typeof value === 'string' && value.trim() === '') ? message : null);

/** Single-line text. required: 'Name is missing. Enter the customer's name.' */
export function textField({
  name, label, value = '', hint, optional, placeholder, maxLength, required, inputMode, lang, readOnly, type = 'text',
  autocomplete = 'off', validate, size,
}) {
  const input = h('input', {
    class: ['field__input', size === 'sm' ? 'field__input--sm' : ''], type, value, placeholder, maxlength: maxLength, inputmode: inputMode,
    lang, readOnly: Boolean(readOnly), autocomplete, spellcheck: 'false', name,
  });
  const reqCheck = required ? requiredCheck(required) : () => null;
  return createField({
    name, label, hint, optional, control: input, input, get: () => input.value, set: (next) => { input.value = next ?? ''; },
    check: (text) => reqCheck(text) ?? validate?.(text) ?? null,
  });
}

export function textareaField({ name, label, value = '', hint, optional, placeholder, maxLength, rows = 3, required, lang }) {
  const input = h('textarea', { class: 'field__input field__textarea', rows, placeholder, maxlength: maxLength, lang, name }, value);
  input.value = value;
  const reqCheck = required ? requiredCheck(required) : () => null;
  return createField({ name, label, hint, optional, control: input, input, get: () => input.value, set: (next) => { input.value = next ?? ''; }, check: reqCheck });
}

/** 3 to 12 fixed choices. options: [{ value: 'a', label: 'A' }]. get() returns the value as a string. */
export function selectField({ name, label, options, value = '', hint, optional, placeholder, required, size }) {
  const input = h('select', { class: ['field__select', size === 'sm' ? 'field__select--sm' : ''], name });
  const fill = (list) => input.replaceChildren(...[...(placeholder !== undefined ? [h('option', { value: '' }, placeholder)] : []),
    ...list.map((option) => h('option', { value: String(option.value), disabled: option.disabled }, option.label))]);
  fill(options);
  input.value = String(value ?? '');
  const field = createField({
    name, label, hint, optional, control: input, input, get: () => input.value, set: (next) => { input.value = String(next ?? ''); },
    check: required ? requiredCheck(required) : undefined,
  });
  /** Replaces the choices after loading, keeping the current choice when it is still there. */
  field.setOptions = (list, keep = input.value) => { fill(list); input.value = String(keep ?? ''); };
  return field;
}

/** One checkbox. get() returns true or false. */
export function checkField({ name, label, checked = false, hint, optional = false }) {
  const input = h('input', { type: 'checkbox', name, checked });
  const text = h('span', { class: 'check__text' }, label);
  const control = h('label', { class: 'check' }, input, text);
  const field = createField({ name, label: '', hint: undefined, optional, control, input, get: () => input.checked, set: (next) => { input.checked = Boolean(next); } });
  field.el.querySelector('.field__label').remove();
  if (hint) field.el.insertBefore(h('span', { class: 'field__hint check-hint' }, hint), field.el.querySelector('.field__error'));
  return field;
}

/** A set of radio buttons. options: [{ value, label, hint? }]. segmented: true for a row of segments. */
export function radioField({ name, label, options, value = '', hint, optional, required, segmented = false }) {
  const inputs = options.map((option) => h('input', { type: 'radio', name, value: String(option.value), checked: String(option.value) === String(value) }));
  const control = segmented
    ? h('div', { class: 'seg' }, options.map((option, index) => h('label', null, inputs[index], h('span', null, option.label))))
    : h('div', { class: 'check-group' }, options.map((option, index) => h('label', { class: 'check' }, inputs[index],
      h('span', { class: 'check__text' }, option.label, option.hint ? h('span', { class: 'check__option-hint' }, option.hint) : null))));
  return createField({
    name, label, hint, optional, control, input: inputs[0], group: true, listenTo: control,
    get: () => inputs.find((input) => input.checked)?.value ?? '',
    set: (next) => { for (const input of inputs) input.checked = input.value === String(next); },
    check: required ? requiredCheck(required) : undefined,
  });
}

export const segmentedField = (options) => radioField({ ...options, segmented: true });

/**
 * Money in LKR. Accepts 12500, 12,500, 12500.50 and pasted "LKR 12,500"; formats 12,500.00 when you leave.
 * get() returns integer cents, or null when empty or not a valid amount. Never a float.
 */
export function moneyField({ name, label, value = null, hint, optional, required, allowZero = true, large = false, placeholder = '0.00' }) {
  const input = h('input', { class: 'field__input', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder, name });
  const control = h('div', { class: ['money', large ? 'money--lg' : ''] }, h('span', { class: 'money__unit' }, session.currencySymbol), input);
  const set = (cents) => { input.value = cents === null || cents === undefined ? '' : formatAmount(cents); };
  set(value);
  const field = createField({
    name, label, hint, optional, control, input, set,
    get: () => readMoney(input.value).cents ?? null,
    check: () => {
      const read = readMoney(input.value, { allowZero });
      if (read.empty) return required ?? null;
      return read.error ?? null;
    },
  });
  input.addEventListener('blur', () => {
    const read = readMoney(input.value);
    if (!read.empty && read.cents !== null && !read.error) set(read.cents);
  });
  return field;
}

/**
 * Whole numbers with thousands separators. Typing above `max` keeps the value and shows the error.
 * Up/Down change by 1, PageUp/PageDown by 10. buttons: true adds the minus and plus buttons.
 * get() returns an integer, or null when empty or not a whole number.
 */
export function quantityField({ name, label, value = null, min = 0, max, unit, hint, optional, required, buttons = false, maxMessage }) {
  const input = h('input', { class: 'field__input qty__input', type: 'text', inputmode: 'numeric', autocomplete: 'off', name });
  const show = (number) => { input.value = number === null || number === undefined ? '' : number.toLocaleString('en-US'); };
  show(value);
  const current = () => (input.value.trim() === '' ? null : parseQuantity(input.value));
  const step = (amount) => {
    const base = current() ?? 0;
    const next = Math.max(min, base + amount);
    show(max !== undefined && next > max ? base : next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  // "1 day", "2 days": the unit is written in the plural and loses its s when the number is 1.
  const unitEl = unit ? h('span', { class: 'qty__unit' }, unit) : null;
  const paintUnit = () => { if (unitEl) unitEl.textContent = current() === 1 ? unit.replace(/s(?= |$)/, '') : unit; };
  input.addEventListener('input', paintUnit);
  const control = h('div', { class: ['qty', buttons ? 'qty--steps' : ''] },
    buttons ? iconButton({ icon: 'minus', label: 'Less', onClick: () => step(-1) }) : null, input,
    buttons ? iconButton({ icon: 'plus', label: 'More', onClick: () => step(1) }) : null,
    unitEl);
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const amount = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[event.key];
    if (amount) { event.preventDefault(); step(amount); }
  });
  const field = createField({
    name, label, hint, optional, control, input, set: (number) => { show(number); paintUnit(); }, get: current,
    check: (number) => {
      if (input.value.trim() === '') return required ?? null;
      if (number === null) return 'Use whole numbers only, such as 20 or 1,200.';
      if (number < min) return min === 1 ? 'Enter 1 or more.' : `Enter ${min} or more.`;
      if (max !== undefined && number > max) return maxMessage ?? `Only ${max.toLocaleString('en-US')} are available.`;
      return null;
    },
  });
  input.addEventListener('blur', () => { const number = current(); if (number !== null) show(number); });
  paintUnit();
  return field;
}

/**
 * A date as 12 Dec 2026. Accepts 12/12/2026 and 12 Dec 2026 and the words today and tomorrow.
 * get() returns YYYY-MM-DD, or '' when empty or not a real date.
 */
export function dateField({ name, label, value = '', hint, optional, required, today = session.today, requiredMessage }) {
  const input = h('input', { class: 'field__input', type: 'text', autocomplete: 'off', placeholder: 'Choose or type a date', name });
  const set = (date) => { input.value = date ? formatDate(date) : ''; input.dataset.date = date ?? ''; };
  set(value);
  const read = () => (input.value.trim() === '' ? '' : (parseDateInput(input.value, today) ?? ''));
  const pop = iconButton({
    icon: 'calendar', label: 'Choose a date', className: 'date__button',
    onClick: () => openDatePicker({ anchor: pop, value: read(), today, onPick: (date) => { set(date); input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); } }),
  });
  input.addEventListener('keydown', (event) => { if (event.altKey && event.key === 'ArrowDown') { event.preventDefault(); pop.click(); } });
  const control = h('div', { class: 'date' }, input, pop);
  const field = createField({
    name, label, hint, optional, control, input, set, get: read,
    check: () => {
      if (input.value.trim() === '') return required ? (requiredMessage ?? required) : null;
      return read() === '' ? 'Enter a date like 28 Jan 2027 or 28/1/2027 (day first).' : null;
    },
  });
  input.addEventListener('blur', () => { const date = read(); if (date) set(date); });
  return field;
}

/** Two date fields joined by a dash. Returns { el, from, to }: pass `from` and `to` to the form separately. */
export function dateRangeField({ from, to, caption, today }) {
  const fromField = dateField({ today, ...from });
  const toField = dateField({ today, ...to });
  const order = () => {
    const [a, b] = [fromField.get(), toField.get()];
    return a && b && b < a ? 'Until date is before the From date. Change one of them.' : null;
  };
  const baseTo = toField.validate;
  toField.validate = () => baseTo() ?? (() => { const message = order(); toField.setError(message); return message; })();
  fromField.onChange(() => {
    const [a, b] = [fromField.get(), toField.get()];
    if (a && b && b < a) { toField.set(a); toField.setError(null); } // picking From beyond Until moves Until to the same day
  });
  return {
    from: fromField, to: toField,
    el: h('div', { class: 'date-range-wrap' },
      h('div', { class: 'date-range' }, fromField.el, h('span', { class: 'date-range__dash', 'aria-hidden': 'true' }, '–'), toField.el),
      caption ? h('p', { class: 'field-note' }, caption) : null),
  };
}

/**
 * The search box: search icon, clear button, debounced 250 ms, Escape clears.
 * Does nothing while an input method is composing (Sinhala typing).
 */
export function searchField({ label = 'Search', placeholder, value = '', onSearch, width }) {
  const input = h('input', { class: 'field__input', type: 'search', value, placeholder, 'aria-label': label, autocomplete: 'off', spellcheck: 'false' });
  const clearButton = iconButton({ icon: 'x', label: 'Clear search', className: 'search__clear', onClick: () => { input.value = ''; fire(); input.focus(); } });
  const wrap = h('div', { class: 'search', style: width ? { width } : undefined }, icon('search'), input, clearButton);
  let last = value;
  const fire = () => { clearButton.hidden = input.value === ''; if (input.value !== last) { last = input.value; onSearch(input.value); } };
  const later = debounce(fire, 250);
  clearButton.hidden = value === '';
  input.addEventListener('input', (event) => { clearButton.hidden = input.value === ''; if (!event.isComposing) later(); });
  input.addEventListener('compositionend', later);
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && input.value !== '') { event.preventDefault(); event.stopPropagation(); input.value = ''; later.cancel(); fire(); }
    if (event.key === 'Enter') { later.cancel(); fire(); }
  });
  return {
    el: wrap, input, focus: () => input.focus(), get: () => input.value,
    set(next) { input.value = next; last = next; clearButton.hidden = next === ''; },
  };
}
