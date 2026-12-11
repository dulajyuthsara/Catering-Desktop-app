/** Panels and definition lists. Never nest a panel in a panel: use dividers and definition lists inside. */
import { h, uid } from '../lib/dom.js';

export function panel({ title, actions = [], body, flush = false, className = '', id = uid('panel') }) {
  return h('section', { class: ['panel', flush ? 'panel--flush' : '', className], 'aria-labelledby': title ? `${id}-title` : undefined },
    title || actions.length > 0
      ? h('header', { class: 'panel__head' }, h('h2', { class: 'panel__title', id: `${id}-title` }, title), h('div', { class: 'panel__actions' }, actions))
      : null,
    h('div', { class: 'panel__body' }, body));
}

/** rows: [label, value] where a value is text or a node. Empty values show "Not set" in muted text. */
export function definitionList(rows, { stacked = false } = {}) {
  return h('dl', { class: ['dl', stacked ? 'dl--stacked' : ''] }, rows.flatMap(([label, value, { lang } = {}]) => {
    const empty = value === null || value === undefined || value === '';
    return [
      h('dt', null, label),
      h('dd', { class: empty ? 'is-muted' : '', lang }, empty ? 'Not set' : value),
    ];
  }));
}
