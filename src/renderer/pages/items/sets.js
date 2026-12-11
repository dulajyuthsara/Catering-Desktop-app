/**
 * Equipment sets (ADR 0011, PC-32): rental items the owner rents together, such as "Set 1: 10 chairs,
 * 2 buffet tables, 1 buffet set", at a price the owner types. A booking copies the set when it is
 * added, so changing a set here never changes a booking. Stock stays on the items.
 */
import { banner } from '../../components/banner.js';
import { button, iconButton } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { checkField, moneyField, quantityField, searchField, textareaField, textField } from '../../components/fields.js';
import { filterBar } from '../../components/filter-bar.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { combobox } from '../../components/pickers.js';
import { emptyState, errorState } from '../../components/states.js';
import { statusPill } from '../../components/status.js';
import { dataTable } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, displayName, money } from '../../lib/format.js';
import { createForm } from '../../lib/form.js';

/** "10 Chair, 2 Buffet table". */
export const contentsText = (items) => items.map((item) => `${count(item.quantity)} ${displayName(item) || item.itemCode}`).join(', ');

/**
 * The items in one set, as one form field named `items`: a line per item with its quantity,
 * and a picker to add more. Each item once (the main process checks it too).
 */
function setItemsField({ items = [], onTotals }) {
  const lines = [];
  const listeners = new Set();
  const fire = () => { onTotals(); for (const fn of listeners) fn(); };
  const body = h('tbody');
  const table = h('div', { class: 'table-scroll panel' }, h('table', { class: 'table table--lines line-table', 'aria-label': 'Items in this set' },
    h('thead', null, h('tr', null, ['Item', 'In one set', 'Price per event', ''].map((label, index) => h('th', { scope: 'col', class: [1, 2].includes(index) ? 'num' : '' }, label || h('span', { class: 'sr-only' }, 'Remove'))))), body));
  const error = h('p', { class: 'line-error', role: 'alert', hidden: true });
  const setError = (message) => { error.hidden = !message; error.textContent = message ?? ''; };
  const paint = () => { table.hidden = lines.length === 0; };

  let picker = null;
  function addLine(source) {
    const line = { itemId: source.itemId, rentalPriceCents: source.rentalPriceCents };
    line.quantity = quantityField({ name: 'itemQuantity', label: `Number of ${namePairText(source)} in one set`, value: source.quantity ?? null, min: 1, required: 'Number is missing.' });
    line.quantity.el.querySelector('label').classList.add('sr-only');
    line.quantity.onChange(fire);
    line.el = h('tr', null,
      h('td', null, h('span', { class: 'cell-stack' }, namePair(source), h('small', null, source.itemCode ?? '', source.archivedAt ? ', archived' : ''))),
      h('td', null, line.quantity.el), h('td', { class: 'num' }, money(source.rentalPriceCents)),
      h('td', null, iconButton({ icon: 'x', label: `Remove ${namePairText(source)}`, onClick: () => { lines.splice(lines.indexOf(line), 1); line.el.remove(); paint(); fire(); picker.focus(); } })));
    lines.push(line);
    body.append(line.el);
    paint();
    return line;
  }

  const has = (item) => lines.some((line) => line.itemId === item.id);
  picker = combobox({
    name: 'setItem', label: 'Add rental item to the set', minChars: 0, placeholder: 'Type an item name or code', optionKey: (item) => item.id, optionText: namePairText,
    search: (search) => api.items.pick({ search, limit: 30 }),
    emptyText: (query) => (query ? `No item found for "${query}".` : 'There are no rental items. Add them under Rental items first.'), isDisabled: has,
    renderOption: (item) => [namePair(item), h('span', { class: 'num' }, has(item) ? 'In this set' : money(item.rentalPriceCents))],
  });
  picker.onChange(() => {
    const item = picker.get();
    if (!item) return;
    const line = addLine({ itemId: item.id, itemCode: item.code, nameEn: item.nameEn, nameSi: item.nameSi, rentalPriceCents: item.rentalPriceCents, quantity: 1 });
    picker.set(null);
    line.quantity.focus();
    setError(null);
    fire();
  });
  for (const item of items) addLine(item);
  paint();

  return {
    name: 'items',
    el: h('div', { class: 'stack' }, h('h3', null, 'Items in one set'), error, table, picker.el),
    get: () => lines.map((line) => ({ itemId: line.itemId, quantity: line.quantity.get() })),
    set() {},
    setError,
    validate() {
      if (lines.length === 0) {
        const message = 'Add at least one rental item to the set.';
        setError(message);
        return message;
      }
      setError(null);
      return lines.map((line) => line.quantity.validate()).find(Boolean) ?? null;
    },
    focus: () => (lines.find((line) => line.quantity.hasError())?.quantity ?? picker).focus(),
    hasError: () => !error.hidden || lines.some((line) => line.quantity.hasError()),
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** What the items would cost one by one, for comparison with the set price. */
    itemsPriceCents: () => lines.reduce((total, line) => total + line.rentalPriceCents * (line.quantity.get() ?? 0), 0),
  };
}

export async function openSetDialog({ set = null, onSaved }) {
  const editing = set !== null;
  const compare = h('p', { class: 'form-note', 'aria-live': 'polite' });
  const fields = {
    nameEn: textField({ name: 'nameEn', label: 'Set name', value: set?.nameEn ?? '', required: 'Set name is missing. For example: Set 1, or Buffet set for 50.', maxLength: 160 }),
    nameSi: textField({ name: 'nameSi', label: 'Sinhala name', value: set?.nameSi ?? '', lang: 'si', maxLength: 160, optional: true }),
    priceCents: moneyField({
      name: 'priceCents', label: 'Price of one set, per event', value: set?.priceCents ?? null,
      hint: 'You decide this price. Like every rental price, the number of days does not change it.', required: 'Price is missing. Enter the price of one set.',
    }),
    notes: textareaField({ name: 'notes', label: 'Notes', value: set?.notes ?? '', optional: true, rows: 2, maxLength: 2000 }),
  };
  const paintCompare = () => {
    const cents = fields.items?.itemsPriceCents() ?? 0;
    compare.textContent = cents > 0 ? `The same items rented one by one: ${money(cents)}.` : '';
  };
  fields.items = setItemsField({ items: set?.items ?? [], onTotals: paintCompare });
  paintCompare();

  let dialog = null;
  const form = createForm({
    fields, title: 'Set', summary: true,
    onReload: () => { dialog.close(); api.equipmentSets.get({ id: set.id }).then((fresh) => openSetDialog({ set: fresh, onSaved })); },
    submit: (values, requestId) => {
      const details = { nameEn: values.nameEn.trim(), nameSi: values.nameSi.trim(), priceCents: values.priceCents, notes: values.notes, items: values.items };
      return editing ? api.equipmentSets.update({ id: set.id, version: set.version, ...details }) : api.equipmentSets.create({ requestId, ...details });
    },
    onSaved: (result) => {
      toast(`${fields.nameEn.get().trim()} saved.`);
      form.unwatch();
      dialog.close(result);
      onSaved?.(result);
    },
  });
  const save = button({ label: 'Save set', variant: 'primary', type: 'submit' });
  form.setButton(save);
  dialog = openDialog({
    title: editing ? 'Edit equipment set' : 'Add equipment set', size: 'lg',
    onSubmit: () => form.submit(), dirty: () => form.isDirty(),
    body: [
      form.slot,
      editing ? h('p', { class: 'form-note' }, 'Bookings that already have this set keep the items and price they were made with.') : null,
      h('div', { class: 'form-grid' },
        h('div', null, fields.nameEn.el), h('div', null, fields.nameSi.el),
        h('div', null, fields.priceCents.el, compare), h('div', null, fields.notes.el)),
      fields.items.el,
    ],
    footer: [button({ label: 'Close', onClick: () => dialog.requestClose() }), save],
  });
  form.bindKeys(dialog.element);
  form.watch();
  dialog.closed.then(() => form.unwatch());
  return dialog;
}

const DEFAULTS = { search: '', archived: false };

export async function mountSets(ctx) {
  const state = Object.assign(ctx.state, { ...DEFAULTS, ...ctx.state });
  // The activity log links here with the set's name.
  if (ctx.query?.search) Object.assign(state, { search: ctx.query.search, archived: true });
  let load = async () => {};
  const openAdd = () => openSetDialog({ onSaved: () => load() });
  const openEdit = async (row) => openSetDialog({ set: await api.equipmentSets.get({ id: row.id }), onSaved: () => load() });
  const add = button({ label: 'Add set', icon: 'plus', variant: 'primary', title: 'Add set (Ctrl+N)', onClick: openAdd });
  ctx.setHeader({ title: 'Equipment sets', actions: [add] });

  const search = searchField({ label: 'Search equipment sets', placeholder: 'Search set name', value: state.search, onSearch: (value) => { state.search = value; load(); } });
  const archived = checkField({ name: 'archived', label: 'Show archived', checked: state.archived });
  archived.onChange(() => { state.archived = archived.get(); load(); });
  const filters = filterBar({
    noun: 'sets', controls: [search.el, archived.el],
    onClear: () => { Object.assign(state, DEFAULTS); search.set(''); archived.set(false); load(); },
  });
  const note = h('div');

  const run = async (work, success) => {
    note.replaceChildren();
    try { await work(); toast(success); await load(); } catch (error) { note.replaceChildren(banner({ tone: 'danger', title: 'Not done.', text: `${messageOf(error)} Nothing was changed.`, dismissible: true })); }
  };

  const table = dataTable({
    label: 'Equipment sets', density: 'two-line',
    rowMenuLabel: (row) => `Actions for ${displayName(row)}`,
    rowMenu: (row) => [
      { label: 'Edit', icon: 'pencil', onSelect: () => openEdit(row) },
      row.archivedAt
        ? { label: 'Restore', icon: 'archive-restore', onSelect: () => run(() => api.equipmentSets.setArchived({ id: row.id, archived: false }), `${displayName(row)} restored.`) }
        : { label: 'Archive', icon: 'archive', onSelect: () => run(() => api.equipmentSets.setArchived({ id: row.id, archived: true }), `${displayName(row)} archived. Bookings that have it keep it.`) },
    ],
    columns: [
      {
        key: 'name', label: 'Set', cell: (row) => h('span', { class: 'cell-stack' },
          h('button', { class: 'link-button', type: 'button', onClick: () => openEdit(row) }, namePair(row, { strong: true })),
          h('small', null, contentsText(row.items)),
          row.archivedItemCount > 0 ? statusPill(`${count(row.archivedItemCount)} archived ${row.archivedItemCount === 1 ? 'item' : 'items'} in it`, 'warning') : null),
      },
      { key: 'units', label: 'Units', num: true, width: '90px', cell: (row) => count(row.unitCount) },
      { key: 'price', label: 'Set price', num: true, width: '140px', cell: (row) => money(row.priceCents) },
      { key: 'single', label: 'Items one by one', num: true, width: '160px', cell: (row) => money(row.itemsPriceCents) },
      { key: 'status', label: 'Status', width: '110px', cell: (row) => (row.archivedAt ? statusPill('Archived', 'neutral') : statusPill('Active', 'success')) },
    ],
  });
  ctx.main.replaceChildren(h('div', { class: 'list-page' }, filters.el, note, table.el));

  load = async () => {
    table.setLoading();
    try {
      const rows = await api.equipmentSets.list({ search: state.search, status: state.archived ? 'all' : 'active' });
      if (!ctx.isCurrent()) return;
      if (rows.length > 0) table.setRows(rows);
      else if (state.search || state.archived) table.setEmpty(emptyState({ icon: 'search', title: 'No sets found', text: 'Change the search, or clear the filters.' }));
      else {
        table.setEmpty(emptyState({
          icon: 'boxes', title: 'No equipment sets yet',
          text: 'A set is rental items you rent together at one price, such as 10 chairs and 2 buffet tables. Add it to a booking in one step.',
          action: { label: 'Add set', icon: 'plus', onClick: openAdd },
        }));
      }
    } catch (error) {
      table.setError(errorState({ title: 'Could not load equipment sets', details: detailsOf(error), onRetry: () => load() }));
    }
  };
  ctx.shortcuts.set('new', openAdd);
  await load();
}
