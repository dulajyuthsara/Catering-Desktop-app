/** Stat tile: a whole-tile link to the filtered list. Problems are said in words in the hint. */
import { h } from '../lib/dom.js';
import { session } from '../lib/session.js';

export function statTile({ label, value, hint, href, isMoney = false, alert = false }) {
  return h('a', { class: ['tile', alert ? 'tile--alert' : ''], href },
    h('span', { class: 'tile__label' }, label),
    h('span', { class: 'tile__figure num' }, isMoney ? h('span', { class: 'tile__unit' }, `${session.currencySymbol} `) : null, value),
    hint ? h('span', { class: 'tile__hint' }, hint) : null);
}
