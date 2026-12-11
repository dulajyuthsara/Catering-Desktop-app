/**
 * The calendar popup behind date fields. Sunday first, today ringed, selected filled.
 * Keys: arrows move a day, Up/Down a week, PageUp/PageDown a month, Shift+PageUp/PageDown a year,
 * Enter picks, Esc closes and gives focus back. Dates are YYYY-MM-DD strings (S-11).
 */
import { addDays, addMonths, formatMonth, monthEnd, monthOf, monthStart, weekdayOf } from '/shared/dates.js';
import { h } from '../lib/dom.js';
import { button, iconButton } from './buttons.js';

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
let openPopup = null;

export function closeDatePicker({ restoreFocus = true } = {}) {
  if (!openPopup) return;
  const { element, anchor, cleanup } = openPopup;
  openPopup = null;
  cleanup();
  element.remove();
  if (restoreFocus) anchor.focus();
}

function shiftMonth(date, months) {
  const month = addMonths(monthOf(date), months);
  const last = Number(monthEnd(month).slice(8));
  return `${month}-${String(Math.min(Number(date.slice(8)), last)).padStart(2, '0')}`;
}

/**
 * @param {{anchor: HTMLElement, value: string, today: string, onPick: (date: string) => void}} options
 */
export function openDatePicker({ anchor, value, today, onPick }) {
  closeDatePicker({ restoreFocus: false });
  let focusDate = value || today;
  const title = h('div', { class: 'datepop__title', 'aria-live': 'polite' });
  const grid = h('div', { class: 'datepop__grid', role: 'grid', 'aria-labelledby': 'datepop-title' });
  title.id = 'datepop-title';
  const element = h('div', { class: 'datepop', role: 'dialog', 'aria-label': 'Choose a date' },
    h('div', { class: 'datepop__head' },
      iconButton({ icon: 'chevron-left', label: 'Previous month', onClick: () => { focusDate = shiftMonth(focusDate, -1); paint(true); } }),
      title,
      iconButton({ icon: 'chevron-right', label: 'Next month', onClick: () => { focusDate = shiftMonth(focusDate, 1); paint(true); } })),
    grid,
    h('div', { class: 'datepop__quick' },
      button({ label: 'Today', variant: 'quiet', size: 'sm', onClick: () => pick(today) }),
      button({ label: 'Tomorrow', variant: 'quiet', size: 'sm', onClick: () => pick(addDays(today, 1)) })));

  function pick(date) {
    closeDatePicker();
    onPick(date);
  }

  function paint(keepFocus) {
    const month = monthOf(focusDate);
    title.textContent = formatMonth(month);
    const first = monthStart(month);
    const start = addDays(first, -weekdayOf(first));
    const cells = DAY_NAMES.map((name) => h('div', { class: 'datepop__dow', role: 'columnheader' }, name));
    for (let index = 0; index < 42; index += 1) {
      const date = addDays(start, index);
      const inMonth = monthOf(date) === month;
      const cell = h('button', {
        class: ['datepop__day', date === today ? 'is-today' : '', date === value ? 'is-selected' : '', inMonth ? '' : 'is-other'],
        type: 'button', role: 'gridcell', tabindex: date === focusDate ? '0' : '-1', 'data-date': date,
        'aria-selected': date === value ? 'true' : 'false', 'aria-label': `${Number(date.slice(8))} ${formatMonth(monthOf(date))}${date === today ? ', today' : ''}`,
        onClick: () => pick(date),
      }, String(Number(date.slice(8))));
      cells.push(cell);
    }
    grid.replaceChildren(...cells);
    if (keepFocus) grid.querySelector(`[data-date="${focusDate}"]`)?.focus();
  }

  const onKey = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeDatePicker(); return; }
    if (!grid.contains(document.activeElement)) return;
    const moves = {
      ArrowLeft: () => addDays(focusDate, -1), ArrowRight: () => addDays(focusDate, 1),
      ArrowUp: () => addDays(focusDate, -7), ArrowDown: () => addDays(focusDate, 7),
      PageUp: () => shiftMonth(focusDate, event.shiftKey ? -12 : -1), PageDown: () => shiftMonth(focusDate, event.shiftKey ? 12 : 1),
    };
    if (moves[event.key]) { event.preventDefault(); focusDate = moves[event.key](); paint(true); }
    else if (event.key === 'Enter') { event.preventDefault(); pick(focusDate); }
  };
  const onOutside = (event) => { if (!element.contains(event.target) && !anchor.contains(event.target)) closeDatePicker({ restoreFocus: false }); };
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onOutside, true);

  const host = anchor.closest('.dialog') ?? document.body;
  host.append(element);
  const box = anchor.getBoundingClientRect();
  element.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - 296))}px`;
  const below = box.bottom + 8 + element.offsetHeight < window.innerHeight;
  element.style.top = `${below ? box.bottom + 4 : Math.max(8, box.top - element.offsetHeight - 4)}px`;
  element.style.zIndex = 'var(--z-tooltip)';
  openPopup = { element, anchor, cleanup: () => { document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onOutside, true); } };
  paint(true);
}
