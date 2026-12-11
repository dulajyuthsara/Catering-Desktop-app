/**
 * Editor step 2, food (Q7). A plate is made of menu items. Its price is the sum of the items, or a price staff
 * agreed (PC-07). Prices, totals and estimates come from the quote: this file only collects what staff choose.
 */
import { button, iconButton } from '../../components/buttons.js';
import { checkField, moneyField, quantityField, textareaField, textField } from '../../components/fields.js';
import { openMenu } from '../../components/menu.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { combobox } from '../../components/pickers.js';
import { emptyState } from '../../components/states.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { money, pluralize } from '../../lib/format.js';

export function createFoodStep({ initial, changed, onProblem }) {
  const plates = [];
  const list = h('div', { class: 'stack' });
  const undo = h('div', { 'aria-live': 'polite' });
  const instructions = textareaField({ name: 'cateringInstructions', label: 'Food instructions', value: initial.cateringInstructions, optional: true, rows: 2, maxLength: 2000, hint: 'For the kitchen. Not printed on invoices.' });
  instructions.onChange(changed);

  function createItem(plate, source) {
    const portions = quantityField({ name: 'portions', label: `Portions of ${namePairText(source)}`, value: source.portions ?? 1, min: 1, max: 100, maxMessage: 'Enter 100 or fewer.', required: 'Enter 1 or more.' });
    portions.el.querySelector('label').classList.add('sr-only');
    portions.onChange(changed);
    const price = h('span', { class: 'num' }, money(source.unitPriceCents));
    const item = { menuItemId: source.menuItemId, portions, price };
    item.el = h('div', { class: 'plate-item' }, namePair(source), portions.el, price, iconButton({
      icon: 'x', label: `Remove ${namePairText(source)}`,
      onClick: () => { plate.items = plate.items.filter((other) => other !== item); item.el.remove(); plate.paintEmpty(); changed(); plate.picker.focus(); },
    }));
    item.locate = { setError: (message) => portions.setError(message), focus: () => portions.focus() };
    return item;
  }

  function createPlate(source = {}) {
    const plate = { items: [] };
    plate.name = textField({ name: 'plateName', label: 'Plate name', value: source.name ?? '', placeholder: 'For example: Wedding lunch plate', required: 'Plate name is missing. Give it a short name.', maxLength: 160 });
    plate.servings = quantityField({ name: 'servings', label: 'Number of plates', value: source.servings ?? null, min: 1, required: 'Number of plates is missing.', unit: 'plates' });
    plate.useAgreed = checkField({ name: 'useAgreed', label: 'Use an agreed price for this plate', checked: (source.agreedPriceCents ?? null) !== null });
    plate.agreed = moneyField({ name: 'agreedPriceCents', label: 'Agreed plate price', value: source.agreedPriceCents ?? null, required: 'Agreed price is missing. Enter it, or remove the tick.' });
    plate.notes = textField({ name: 'plateNotes', label: 'Note for this plate', value: source.notes ?? '', optional: true, maxLength: 400 });
    plate.agreed.el.hidden = !plate.useAgreed.get();
    plate.useAgreed.onChange(() => { plate.agreed.el.hidden = !plate.useAgreed.get(); if (plate.useAgreed.get()) plate.agreed.focus(); changed(); });
    for (const field of [plate.name, plate.servings, plate.agreed, plate.notes]) field.onChange(changed);

    const rows = h('div', { class: 'plate-items-list' });
    const none = h('p', { class: 'panel__note' }, 'No food on this plate yet.');
    const problem = h('p', { class: 'line-error', role: 'alert', hidden: true });
    plate.paintEmpty = () => { none.hidden = plate.items.length > 0; };
    plate.add = (item) => { const entry = createItem(plate, item); plate.items.push(entry); rows.append(entry.el); plate.paintEmpty(); };
    plate.picker = combobox({
      name: 'menuItem', label: 'Add food', minChars: 0, placeholder: 'Type a food name or code', optionKey: (item) => item.id, optionText: namePairText,
      search: (search) => api.menuItems.pick({ search, limit: 30 }), emptyText: (query) => (query ? `No food found for "${query}".` : 'The food menu is empty. Add food under Food menu first.'),
      isDisabled: (item) => plate.items.some((entry) => entry.menuItemId === item.id),
      renderOption: (item) => [namePair(item), h('span', { class: 'num' }, plate.items.some((entry) => entry.menuItemId === item.id) ? 'On this plate' : money(item.sellingPriceCents))],
    });
    plate.picker.onChange(() => {
      const chosen = plate.picker.get();
      if (!chosen) return;
      plate.add({ menuItemId: chosen.id, nameEn: chosen.nameEn, nameSi: chosen.nameSi, unitPriceCents: chosen.sellingPriceCents, portions: 1 });
      plate.picker.set(null);
      locateItems.setError(null);
      changed();
      plate.picker.focus();
    });
    const locateItems = { setError: (message) => { problem.hidden = !message; problem.textContent = message ?? ''; }, focus: () => plate.picker.focus() };
    plate.locateItems = locateItems;
    plate.calculated = h('span', null, '');
    plate.total = h('strong', { class: 'num' }, '');
    plate.estimate = h('p', { class: 'form-note' });
    plate.el = h('section', { class: 'panel plate', 'aria-label': 'Plate' },
      h('div', { class: 'plate__head' }, plate.name.el, plate.servings.el, iconButton({ icon: 'trash-2', label: 'Remove plate', danger: true, onClick: () => removePlate(plate) })),
      h('div', { class: 'plate-items-head' }, h('span', null, 'Food'), h('span', null, 'Portions per plate'), h('span', { class: 'num' }, 'Price per portion')),
      rows, none, problem, h('div', { class: 'plate__picker' }, plate.picker.el),
      h('div', { class: 'plate__price' }, h('div', null, h('p', null, 'Plate price from items: ', plate.calculated), plate.useAgreed.el, plate.agreed.el), h('div', { class: 'plate__total' }, h('span', null, 'Plates total'), plate.total, plate.estimate)),
      h('div', { class: 'plate__notes' }, plate.notes.el));
    for (const item of source.items ?? []) plate.add(item);
    plate.paintEmpty();
    return plate;
  }

  function paint() {
    list.replaceChildren(...(plates.length > 0 ? plates.map((plate) => plate.el) : [emptyState({ icon: 'utensils', title: 'No food on this booking', text: 'Skip this step for equipment only.' })]));
  }

  function addPlate(source, { focus = true } = {}) {
    const plate = createPlate(source);
    plates.push(plate);
    paint();
    if (focus) { changed(); (source ? plate.servings : plate.name).focus(); }
  }

  /** Nothing is saved yet, so there is no question. The plate can be brought back for a moment. */
  function removePlate(plate) {
    const index = plates.indexOf(plate);
    plates.splice(index, 1);
    paint();
    changed();
    const restore = button({ label: 'Undo', variant: 'quiet', size: 'sm', onClick: () => { plates.splice(index, 0, plate); undo.replaceChildren(); paint(); changed(); plate.name.focus(); } });
    const line = h('p', { class: 'undo-line' }, 'Plate removed. ', restore);
    undo.replaceChildren(line);
    restore.focus();
    setTimeout(() => line.remove(), 8000);
  }

  const saved = button({ label: 'Add a saved plate', 'aria-haspopup': 'menu', onClick: async () => {
    try {
      const templates = await api.costing.listTemplates({ includeArchived: false });
      openMenu(saved, templates.length > 0 ? templates.map((template) => ({ label: template.name, icon: 'utensils', onSelect: () => useTemplate(template.id) })) : [{ heading: 'No saved plates. Save one in Menu costing.' }], { label: 'Saved plates' });
    } catch (error) { onProblem(error); }
  } });
  async function useTemplate(id) {
    try {
      const { name, agreedPriceCents, notes, calculation } = await api.costing.getTemplate({ id });
      addPlate({ name, agreedPriceCents, notes, servings: null, items: calculation.lines.filter((line) => line.archivedAt === null) });
    } catch (error) { onProblem(error); }
  }

  for (const menu of initial.menus) addPlate(menu, { focus: false });
  paint();

  const isCountable = (plate) => plate.servings.get() >= 1 && (!plate.useAgreed.get() || plate.agreed.get() !== null) && plate.items.every((item) => item.portions.get() >= 1 && item.portions.get() <= 100);
  const inputOf = (plate, lenient) => ({
    name: plate.name.get().trim() || (lenient ? 'Plate' : ''), servings: plate.servings.get(), agreedPriceCents: plate.useAgreed.get() ? plate.agreed.get() : null,
    notes: plate.notes.get(), items: plate.items.map((item) => ({ menuItemId: item.menuItemId, portions: item.portions.get() })),
  });

  return {
    id: 'food',
    el: h('div', { class: 'stack' }, undo, list, h('div', { class: 'row' }, button({ label: 'Add plate', icon: 'plus', onClick: () => addPlate() }), saved), instructions.el),
    /** `lenient` leaves out plates that are still being typed, so the summary keeps working. */
    read: ({ lenient = false } = {}) => ({
      menus: plates.filter((plate) => !lenient || isCountable(plate)).map((plate) => inputOf(plate, lenient)), cateringInstructions: instructions.get(),
    }),
    isComplete: () => plates.every(isCountable),
    problems: () => plates.flatMap((plate, index) => [
      ['name', plate.name], ['servings', plate.servings], ...(plate.useAgreed.get() ? [['agreedPriceCents', plate.agreed]] : []),
      ...plate.items.map((item, position) => [`items.${position}.portions`, item.portions]),
    ].map(([name, field]) => ({ step: 'food', field: `menus.${index}.${name}`, message: field.validate() })).filter((problem) => problem.message)),
    locate(field) {
      const [, index, name, position] = field.split('.');
      const plate = plates[Number(index)];
      if (!plate) return { setError() {}, focus: () => list.querySelector('input, button')?.focus() };
      if (name === 'items') return plate.items[Number(position)]?.locate ?? plate.locateItems;
      return { name: plate.name, servings: plate.servings, agreedPriceCents: plate.agreed, useAgreed: plate.useAgreed }[name] ?? plate.locateItems;
    },
    apply({ menus, pricing }) {
      const sent = plates.filter(isCountable);
      for (const plate of plates) { plate.total.textContent = ''; plate.calculated.textContent = '-'; plate.estimate.textContent = ''; }
      sent.forEach((plate, index) => {
        const result = pricing.menus[index];
        if (!result || menus[index].items.length !== plate.items.length) return;
        plate.calculated.textContent = money(result.calculatedPriceCents);
        plate.total.textContent = money(result.revenueCents);
        plate.items.forEach((item, position) => { item.price.textContent = money(menus[index].items[position].unitPriceCents); });
        plate.estimate.textContent = result.costsComplete
          ? `Estimated: cost ${money(result.plateCostCents)}, profit ${money(result.plateProfitCents)} per plate${result.marginPercent === null ? '' : `, margin ${result.marginPercent}%`}`
          : `Cost not set for ${pluralize(result.missingCosts, 'item')}`;
      });
    },
    focus: () => (plates[0]?.name ?? { focus: () => list.parentElement.querySelector('button')?.focus() }).focus(),
  };
}
