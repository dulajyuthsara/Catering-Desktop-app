/**
 * Plate calculator (SCREENS 16, Q7, Q31, PC-07, PC-08). Staff choose food and portions; `costing:calculate` returns
 * every figure and this page only shows them, labelled "Estimated" (F-10). A food item without a cost is named, and
 * the profit is not shown as if it were complete. An agreed plate price replaces the sum of the items (PC-07).
 */
import { banner } from '../../components/banner.js';
import { button, iconButton } from '../../components/buttons.js';
import { checkField, moneyField, quantityField } from '../../components/fields.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { panel } from '../../components/panel.js';
import { combobox } from '../../components/pickers.js';
import { errorState } from '../../components/states.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { debounce, h } from '../../lib/dom.js';
import { displayName, money, pluralize } from '../../lib/format.js';
import { openSavePlateDialog } from './save-plate.js';
import { costingTabs, percent } from './shared.js';

const figure = (label, value) => [h('dt', null, label), h('dd', null, value)];

export async function mountPlate(ctx) {
  const templateId = ctx.params.id ? Number(ctx.params.id) : null;
  let template = null;
  if (templateId !== null) {
    ctx.setHeader({ title: 'Saved plate', breadcrumbs: [{ label: 'Menu costing', href: '#/costing' }, { label: '...' }] });
    try { template = await api.costing.getTemplate({ id: templateId }); } catch (error) {
      if (!ctx.isCurrent()) return;
      ctx.main.replaceChildren(errorState({ title: 'Could not open this plate', message: `${messageOf(error)} Nothing was changed.`, details: detailsOf(error), onRetry: () => ctx.navigate(`/costing/${templateId}`) }));
      return;
    }
    if (!ctx.isCurrent()) return;
  }

  const servings = quantityField({ name: 'servings', label: 'Number of plates', value: template?.servings ?? 1, min: 1, unit: 'plates', required: 'Number of plates is missing. Enter 1 or more.' });
  const useAgreed = checkField({ name: 'useAgreed', label: 'Use an agreed price for one plate', checked: (template?.agreedPriceCents ?? null) !== null });
  const agreed = moneyField({ name: 'agreedPriceCents', label: 'Agreed price per plate', value: template?.agreedPriceCents ?? null, allowZero: false, required: 'Agreed price is missing. Enter it, or remove the tick.' });
  const lines = [];
  const lineList = h('div', { class: 'plate-lines' });
  const results = h('div', { class: 'plate-results', 'aria-live': 'polite' });
  let calls = 0;
  let baseline = '';

  const read = () => ({
    servings: servings.get(), agreedPriceCents: useAgreed.get() ? agreed.get() : null,
    items: lines.map((line) => ({ menuItemId: line.menuItemId, portions: line.portions.get() })),
  });
  const complete = () => {
    const now = read();
    return lines.length > 0 && now.servings >= 1 && (!useAgreed.get() || now.agreedPriceCents !== null) && now.items.every((item) => item.portions >= 1);
  };
  ctx.guard(() => JSON.stringify(read()) !== baseline);

  function showResults(result) {
    const per = result.costsComplete;
    const missing = result.lines.filter((line) => line.unitCostCents === null);
    results.replaceChildren(
      ...(missing.length > 0 ? [banner({
        tone: 'warning',
        text: `Cost is not set for ${missing.map(displayName).join(', ')}, so the profit is not complete.`,
        action: { label: 'Set the cost', onClick: () => ctx.navigate('/costing') },
      })] : []),
      h('h3', null, 'Per plate', h('span', { class: 'estimate-tag' }, 'Estimated')),
      h('dl', { class: 'dl' },
        ...figure(result.agreedPriceCents === null ? 'Price per plate' : 'Agreed price per plate', money(result.platePriceCents)),
        ...(result.agreedPriceCents === null ? [] : figure('Items added up', money(result.calculatedPriceCents))),
        ...figure('Cost per plate', per ? money(result.plateCostCents) : 'Not complete'),
        ...figure('Profit per plate', per ? money(result.plateProfitCents) : '-'),
        ...figure('Margin', per ? percent(result.marginPercent) : '-')),
      h('h3', null, `For ${pluralize(result.servings, 'plate')}`, h('span', { class: 'estimate-tag' }, 'Estimated')),
      h('dl', { class: 'dl' },
        ...figure('Total selling price', money(result.revenueCents)),
        ...figure('Total food cost', per ? money(result.costCents) : 'Not complete'),
        ...figure('Total profit', per ? money(result.profitCents) : '-'),
        ...figure('Margin', per ? percent(result.marginPercent) : '-')),
      h('p', { class: 'costing-note' }, 'Cost and profit are for the office only. They are not expenses and are never printed for customers.'));
  }

  /** The newest answer wins: an older, slower one must not draw over it. */
  const calculate = debounce(async () => {
    const mine = (calls += 1);
    if (!complete()) {
      results.replaceChildren(h('p', { class: 'form-note' }, lines.length === 0 ? 'Add food to the plate to see the estimate.' : 'Fill in the portions and the number of plates to see the estimate.'));
      return;
    }
    try {
      const result = await api.costing.calculate(read());
      if (mine === calls && ctx.isCurrent()) showResults(result);
    } catch (error) {
      if (mine === calls && ctx.isCurrent()) results.replaceChildren(banner({ tone: 'danger', title: 'Could not work this out.', text: `${messageOf(error)} Nothing was saved.` }));
    }
  }, 250);

  function addLine(source) {
    const portions = quantityField({ name: 'portions', label: `Portions of ${namePairText(source)}`, value: source.portions ?? 1, min: 1, required: 'Enter 1 or more.' });
    portions.el.querySelector('label')?.classList.add('sr-only');
    portions.onChange(calculate);
    const line = { menuItemId: source.menuItemId, portions };
    line.el = h('div', { class: 'plate-line' },
      h('span', { class: 'cell-stack' }, namePair(source),
        source.archivedAt ? h('small', { class: 'line-error' }, 'Archived. Remove it, or restore it on the Food menu.') : null),
      portions.el,
      iconButton({ icon: 'x', label: `Remove ${namePairText(source)}`, onClick: () => { lines.splice(lines.indexOf(line), 1); line.el.remove(); calculate(); picker.focus(); } }));
    lines.push(line);
    lineList.append(line.el);
    calculate();
  }

  const picker = combobox({
    name: 'menuItem', label: 'Add food', minChars: 0, placeholder: 'Type a food name or code', optionKey: (item) => item.id, optionText: namePairText,
    search: (search) => api.menuItems.pick({ search, limit: 30 }),
    emptyText: (query) => (query ? `No food found for "${query}".` : 'The food menu is empty. Add food on the Food menu first.'),
    isDisabled: (item) => lines.some((line) => line.menuItemId === item.id),
    renderOption: (item) => [namePair(item), h('span', { class: 'num' }, lines.some((line) => line.menuItemId === item.id) ? 'On this plate' : money(item.sellingPriceCents))],
  });
  picker.onChange(() => {
    const chosen = picker.get();
    if (!chosen) return;
    addLine({ menuItemId: chosen.id, nameEn: chosen.nameEn, nameSi: chosen.nameSi, portions: 1 });
    picker.set(null);
    picker.focus();
  });

  for (const line of template?.calculation.lines ?? []) addLine(line);
  for (const field of [servings, agreed]) field.onChange(calculate);
  useAgreed.onChange(() => { agreed.el.hidden = !useAgreed.get(); if (useAgreed.get()) agreed.focus(); calculate(); });
  agreed.el.hidden = !useAgreed.get();
  baseline = JSON.stringify(read());

  function startAgain() {
    for (const line of lines.splice(0)) line.el.remove();
    servings.reset(1); useAgreed.reset(false); agreed.reset(null); agreed.el.hidden = true;
    calculate();
    picker.focus();
  }
  /** Header and Save button for the plate as it is now. After a change to a saved plate the version moves on, so it is read again. */
  const paintHeader = () => ctx.setHeader({
    title: template ? template.name : 'Menu costing', subtitle: 'Estimated figures. Not actual expenses.',
    breadcrumbs: template ? [{ label: 'Menu costing', href: '#/costing?tab=saved' }, { label: template.name }] : undefined,
    actions: [
      button({ label: 'Start again', variant: 'quiet', onClick: startAgain }),
      button({ label: template ? 'Save changes' : 'Save this plate', variant: 'primary', title: 'Save this plate (Ctrl+S)', onClick: save }),
    ],
  });
  const save = () => {
    // Every message appears beside its field and the first one is focused (README rule 7), also when only a portion is wrong.
    const checked = [servings, ...(useAgreed.get() ? [agreed] : []), ...lines.map((line) => line.portions)];
    const wrong = checked.filter((field) => field.validate() !== null);
    if (lines.length === 0) { picker.setError('Add at least one food item first.'); picker.focus(); return; }
    if (wrong.length > 0) { wrong[0].focus(); return; }
    if (!complete()) return;
    openSavePlateDialog({
      template, plate: read(),
      onSaved: async (id) => {
        baseline = JSON.stringify(read());
        if (template) { template = await api.costing.getTemplate({ id }); paintHeader(); } else ctx.navigate(`/costing/${id}`);
      },
    });
  };

  const tabStrip = costingTabs(ctx, 'plate');
  paintHeader();
  ctx.shortcuts.set('save', save);

  tabStrip.panel.append(h('div', { class: 'plate-layout' },
    panel({ title: 'The plate', body: h('div', { class: 'stack' },
      h('div', { class: 'form-grid' }, servings.el, h('div', null, useAgreed.el, agreed.el)),
      picker.el, lineList, h('p', { class: 'form-note' }, 'Price, cost and portions of each food item come from the Food menu as it is today.')) }),
    panel({ title: 'Estimate', className: 'plate-results-panel', body: [results] })));
  ctx.main.replaceChildren(h('div', { class: 'stack' }, tabStrip.el, tabStrip.panel));
  tabStrip.start();
  calculate();
  if (!template) {
    // The cursor is ready for typing, but the list stays closed until the person types, clicks or presses the down arrow.
    picker.input.dataset.quietFocus = '1';
    picker.focus();
    delete picker.input.dataset.quietFocus;
    picker.input.addEventListener('click', () => { if (picker.input.getAttribute('aria-expanded') !== 'true' && !picker.get()) picker.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
  }
}
