/**
 * English line first, Sinhala line beneath. One language alone is shown alone (Q17).
 * The Sinhala span carries lang="si" so the right font and line height apply.
 */
import { h } from '../lib/dom.js';

export function namePair({ nameEn, nameSi }, { strong = false, className = '' } = {}) {
  return h('span', { class: ['name-pair', strong ? 'name-pair--strong' : '', className] },
    nameEn ? h('span', { class: 'name-pair__en truncate', title: nameEn }, nameEn) : null,
    nameSi ? h('span', { class: ['name-pair__si truncate', nameEn ? '' : 'name-pair__si--only'], lang: 'si', title: nameSi }, nameSi) : null);
}

/** Single-line form for chips and summary lines: "Plate / පිඟාන". */
export function namePairInline({ nameEn, nameSi }) {
  if (nameEn && nameSi) return h('span', { class: 'name-inline' }, nameEn, ' / ', h('span', { lang: 'si' }, nameSi));
  return h('span', { class: 'name-inline' }, nameSi ? h('span', { lang: 'si' }, nameSi) : nameEn);
}

/** The same as plain text, for aria-labels, titles and menu text. */
export function namePairText({ nameEn, nameSi }) {
  return [nameEn, nameSi].filter(Boolean).join(' / ');
}
