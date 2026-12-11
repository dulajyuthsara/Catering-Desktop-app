/**
 * A generic asynchronous combobox for customers, rental items and menu items.
 * The caller supplies `search(query)` (a call to the main process) and how to draw one result.
 * Keyboard: type, Down/Up, Enter picks, Esc closes and keeps the text, Tab leaves.
 * Does not search while an input method is composing.
 */
import { debounce, h, uid } from '../lib/dom.js';
import { button } from './buttons.js';
import { messageOf } from '../lib/api.js';
import { textField } from './fields.js';

/**
 * @param {{name: string, label: string, search: (query: string) => Promise<any[]>,
 *   optionKey: (option: any) => string|number, optionText: (option: any) => string,
 *   renderOption?: (option: any) => Node|string, renderChosen?: (option: any) => Node,
 *   isDisabled?: (option: any) => boolean, minChars?: number, value?: any, placeholder?: string,
 *   hint?: string, optional?: boolean, required?: string, addNew?: {label: string, onSelect: (query: string) => void},
 *   emptyText?: (query: string) => string}} options
 * Returns the standard field interface; get() returns the chosen option or null.
 */
export function combobox(options) {
  const {
    name, label, search, optionKey, optionText, renderOption = optionText, renderChosen, isDisabled = () => false,
    minChars = 2, value = null, placeholder, hint, optional, required, addNew, emptyText = (query) => `Nothing found for "${query}".`,
  } = options;
  const listId = uid('listbox');
  const input = h('input', {
    class: 'field__input', type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: 'false', placeholder, name,
    'aria-expanded': 'false', 'aria-controls': listId, 'aria-autocomplete': 'list',
  });
  const list = h('div', { class: 'picker__list', role: 'listbox', id: listId, hidden: true, 'aria-label': label });
  const change = button({ label: 'Change', variant: 'quiet', size: 'sm', hidden: true, onClick: () => reset(true) });
  const chosenBox = h('div', { class: 'picker__details', hidden: true });
  const wrap = h('div', { class: 'picker' }, h('div', { class: 'row' }, input, change), list, chosenBox);
  wrap.querySelector('.row').style.flexWrap = 'nowrap';
  input.style.flex = '1';

  let chosen = null;
  let shown = [];
  let active = -1;
  let sequence = 0;
  const listeners = new Set();

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
  const message = (text) => { list.replaceChildren(h('div', { class: 'picker__message', role: 'status' }, text)); list.hidden = false; input.setAttribute('aria-expanded', 'true'); };

  function paintActive() {
    [...list.querySelectorAll('[role=option]')].forEach((row, index) => {
      row.setAttribute('aria-selected', String(index === active));
      if (index === active) { input.setAttribute('aria-activedescendant', row.id); row.scrollIntoView({ block: 'nearest' }); }
    });
  }

  function choose(option) {
    chosen = option;
    input.value = optionText(option);
    input.readOnly = true;
    change.hidden = false;
    if (renderChosen) { chosenBox.replaceChildren(renderChosen(option)); chosenBox.hidden = false; }
    close();
    field.setError(null);
    for (const fn of listeners) fn(field);
  }

  function reset(focus) {
    chosen = null;
    input.readOnly = false;
    input.value = '';
    change.hidden = true;
    chosenBox.hidden = true;
    chosenBox.replaceChildren();
    close();
    for (const fn of listeners) fn(field);
    if (focus) input.focus();
  }

  function draw(results, query) {
    shown = results;
    const rows = results.map((option, index) => {
      const disabled = isDisabled(option);
      const row = h('div', { class: 'picker__option', role: 'option', id: `${listId}-${index}`, 'aria-selected': 'false', 'aria-disabled': disabled ? 'true' : undefined }, renderOption(option));
      row.addEventListener('mousedown', (event) => event.preventDefault());
      row.addEventListener('click', () => { if (!disabled) choose(option); });
      return row;
    });
    if (results.length === 0) rows.push(h('div', { class: 'picker__message', role: 'status' }, emptyText(query)));
    if (addNew) {
      const row = h('div', { class: 'picker__option', role: 'option', id: `${listId}-new`, 'aria-selected': 'false' }, h('strong', null, addNew.label));
      row.addEventListener('mousedown', (event) => event.preventDefault());
      row.addEventListener('click', () => { close(); addNew.onSelect(query); });
      rows.push(row);
    }
    list.replaceChildren(...rows);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    active = results.findIndex((option) => !isDisabled(option));
    paintActive();
  }

  const run = async () => {
    const query = input.value.trim();
    if (query.length < minChars) { close(); return; }
    const mine = (sequence += 1);
    message('Searching...');
    try {
      const results = await search(query);
      if (mine === sequence && !input.readOnly) draw(results, query);
    } catch (error) {
      if (mine === sequence) message(`Could not search. ${messageOf(error)}`);
    }
  };
  const later = debounce(run, 200);

  input.addEventListener('input', (event) => { if (!event.isComposing) later(); });
  input.addEventListener('compositionend', later);
  // A page may put the cursor here on arrival (data-quiet-focus) without the list covering the page; click, typing and arrow keys open it.
  input.addEventListener('focus', () => { if (minChars === 0 && !chosen && !input.dataset.quietFocus) run(); });
  input.addEventListener('blur', () => { later.cancel(); sequence += 1; close(); });
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const selectable = shown.map((option, index) => (isDisabled(option) ? -1 : index)).filter((index) => index >= 0);
    const move = (step) => {
      if (list.hidden) { run(); return; }
      const position = selectable.indexOf(active);
      active = selectable[(position + step + selectable.length) % selectable.length] ?? -1;
      paintActive();
    };
    if (event.key === 'ArrowDown') { event.preventDefault(); move(1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); move(-1); }
    else if (event.key === 'Enter' && !list.hidden && active >= 0) { event.preventDefault(); choose(shown[active]); }
    else if (event.key === 'Escape' && !list.hidden) { event.preventDefault(); event.stopPropagation(); close(); }
  });

  const field = buildFrame({ name, label, hint, optional, wrap, input, required, get: () => chosen, set: (option) => (option ? choose(option) : reset(false)), listeners, optionKey });
  if (value) choose(value);
  return field;
}

/** Borrows the frame (label, hint, error) from a text field, then swaps in the combobox control. */
function buildFrame({ name, label, hint, optional, wrap, input, required, get, set, listeners }) {
  const frame = textField({ name, label, hint, optional });
  const control = frame.el.querySelector('.field__input');
  control.replaceWith(wrap);
  const labelEl = frame.el.querySelector('.field__label');
  input.id = control.id;
  labelEl.setAttribute('for', input.id);
  input.setAttribute('aria-describedby', control.getAttribute('aria-describedby'));
  const field = {
    ...frame, input, get, set,
    check: () => (required && get() === null ? required : null),
    validate() { const message = required && get() === null ? required : null; field.setError(message); return message; },
    setError(message) {
      frame.setError(message);
      if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    },
    focus() { (input.readOnly ? wrap.querySelector('button') : input).focus(); },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset(next) { set(next); field.setError(null); },
  };
  return field;
}
