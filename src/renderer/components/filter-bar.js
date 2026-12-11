/** The row of filters above a list. Applies instantly, remembered while the program is open. */
import { h } from '../lib/dom.js';
import { button } from './buttons.js';

/**
 * @param {{controls: Node[], noun: string, onClear: () => void}} options
 * Returns { el, setCount(shown, all), setActive(bool) }.
 */
/** "bookings" -> "booking" for a count of 1, "entries" -> "entry". */
const singular = (noun) => (/ies$/.test(noun) ? noun.replace(/ies$/, 'y') : /[^s]s$/.test(noun) ? noun.slice(0, -1) : noun);

export function filterBar({ controls, noun, onClear }) {
  const clear = button({ label: 'Clear filters', variant: 'quiet', onClick: onClear, hidden: true });
  const counter = h('span', { class: 'filter-bar__count', 'aria-live': 'polite' });
  return {
    el: h('div', { class: 'filter-bar', role: 'search' }, controls, clear, counter),
    /** Runs the same code as pressing Clear filters. */
    clearFilters: () => onClear(),
    setActive: (active) => { clear.hidden = !active; },
    /** "32 of 210 items" when filtered, "210 items" when not. */
    setCount(shown, all) {
      const text = (n) => `${n.toLocaleString('en-US')}`;
      const word = (n) => (n === 1 ? singular(noun) : noun);
      counter.textContent = all !== undefined && all !== shown ? `${text(shown)} of ${text(all)} ${word(all)}` : `${text(shown)} ${word(shown)}`;
    },
    clearCount: () => { counter.textContent = ''; },
  };
}
