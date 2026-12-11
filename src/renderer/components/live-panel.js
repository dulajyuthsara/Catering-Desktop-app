/**
 * A panel that loads its own records: skeleton, content, or an error with "Try again" inside this panel only, so that
 * one problem never empties a whole page.
 *
 *   const owing = livePanel({ title: 'Customers who owe money', noun: 'balances', load: () => api.dashboard.owing(),
 *     render: (result) => ({ body: [...], actions: [...] }), isCurrent: ctx.isCurrent });
 *   ctx.on('data-changed', owing.reload);
 */
import { detailsOf } from '../lib/api.js';
import { h, uid } from '../lib/dom.js';
import { errorState, skeleton } from './states.js';

export function livePanel({ title, noun, load, render, isCurrent, rows = 4, flush = false, className = '' }) {
  const id = uid('panel');
  const actions = h('div', { class: 'panel__actions' });
  const body = h('div', { class: 'panel__body' }, skeleton({ rows, label: `Loading ${noun}` }));
  const el = h('section', { class: ['panel', flush ? 'panel--flush' : '', className], 'aria-labelledby': id },
    h('header', { class: 'panel__head' }, h('h2', { class: 'panel__title', id }, title), actions), body);
  let latest = 0;

  async function reload() {
    const mine = (latest += 1);
    try {
      const result = await load();
      if (mine !== latest || !isCurrent()) return;
      const view = render(result);
      actions.replaceChildren(...(view.actions ?? []));
      body.replaceChildren(...view.body);
    } catch (error) {
      if (mine !== latest || !isCurrent()) return;
      actions.replaceChildren();
      body.replaceChildren(errorState({ title: `Could not load ${noun}`, details: detailsOf(error), onRetry: reload }));
    }
  }
  return { el, reload };
}
