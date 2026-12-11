/**
 * The filter controls above lists and reports. Each one reads and writes one key of `state` (two for dates) and calls
 * `changed` after a real change. The kinds are described at the top of list-page.js, and `pick` is for one record:
 *   { type: 'pick', key: 'customerId', label: 'Customer', placeholder, search: (text) => Promise<records>, optionText }
 */
import { h } from '../lib/dom.js';
import { checkField, dateField, searchField, selectField } from './fields.js';
import { combobox } from './pickers.js';

/** Hides the label but keeps it for screen readers: the control says what it filters. */
function compact(field, label) {
  field.el.classList.add('field--inline');
  field.el.querySelector('.field__label')?.classList.add('sr-only');
  field.input.setAttribute('aria-label', label);
  return field;
}

const BUILDERS = {
  search(filter, state, changed) {
    const field = searchField({
      label: filter.label, placeholder: filter.placeholder, value: state[filter.key],
      onSearch: (value) => { state[filter.key] = value.trim(); changed(); },
    });
    return { el: field.el, sync: () => field.set(state[filter.key]), focus: () => field.focus() };
  },
  select(filter, state, changed) {
    const fixed = Array.isArray(filter.options) ? filter.options : [];
    const field = compact(selectField({
      name: filter.key, label: filter.label, placeholder: filter.any ?? `Any ${filter.label.toLowerCase()}`, options: fixed, value: state[filter.key],
    }), filter.label);
    field.onChange(() => { if (state[filter.key] !== field.get()) { state[filter.key] = field.get(); changed(); } });
    if (typeof filter.options === 'function') {
      filter.options().then((options) => field.setOptions(options, state[filter.key])).catch(() => {});
    }
    return { el: field.el, sync: () => field.set(state[filter.key]) };
  },
  check(filter, state, changed) {
    const field = checkField({ name: filter.key, label: filter.label, checked: state[filter.key] });
    field.onChange(() => { if (state[filter.key] !== field.get()) { state[filter.key] = field.get(); changed(); } });
    return { el: field.el, sync: () => field.set(state[filter.key]) };
  },
  /** Applies when both ends make sense. A half-typed date waits, and shows nothing as wrong yet. */
  dates(filter, state, changed) {
    const build = (key, word) => {
      const field = compact(dateField({ name: key, label: `${filter.label}: ${word}`, value: state[key] }), `${filter.label}: ${word}`);
      field.input.placeholder = word === 'from' ? 'From date' : 'Until date';
      field.onChange(() => {
        const value = field.get();
        if (value === state[key] || (value === '' && field.input.value.trim() !== '')) return;
        state[key] = value;
        if (state[filter.from] && state[filter.to] && state[filter.to] < state[filter.from]) {
          toField.setError('Before the from date');
          return;
        }
        toField.setError(null);
        changed();
      });
      return field;
    };
    const fromField = build(filter.from, 'from');
    const toField = build(filter.to, 'until');
    return {
      el: h('div', { class: 'filter-dates', role: 'group', 'aria-label': filter.label }, fromField.el, h('span', { 'aria-hidden': 'true' }, '–'), toField.el),
      sync: () => { fromField.reset(state[filter.from]); toField.reset(state[filter.to]); },
    };
  },
  /** One record, chosen by typing. The state keeps its id. */
  pick(filter, state, changed) {
    const field = compact(combobox({
      name: filter.key, label: filter.label, placeholder: filter.placeholder, minChars: 0, optionKey: (option) => option.id,
      optionText: filter.optionText, search: filter.search, emptyText: () => 'Nothing found.',
    }), filter.label);
    field.onChange(() => { const id = field.get()?.id ?? ''; if (state[filter.key] !== id) { state[filter.key] = id; changed(); } });
    return { el: h('div', { class: 'filter-pick' }, field.el), sync: () => { if (state[filter.key] === '') field.reset(null); } };
  },
};

const keysOf = (filter) => (filter.type === 'dates' ? [filter.from, filter.to] : [filter.key]);

/** Every filter key with its empty value. */
export const blankFilters = (filters) => Object.fromEntries(filters.flatMap((filter) => keysOf(filter).map((key) => [key, filter.type === 'check' ? false : ''])));

/** One control for each filter: { el, sync(), focus?() }. `sync` shows what the state says, after it was changed from outside. */
export const buildFilters = (filters, state, changed) => filters.map((filter) => BUILDERS[filter.type](filter, state, changed));
