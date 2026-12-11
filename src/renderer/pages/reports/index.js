/**
 * Reports (SCREENS section 21, Q25): the list on the left, the chosen report on the right. The main process names the
 * reports and says which filters each one has. #/reports?report=bookings opens one of them.
 */
import { noticeSlot } from '../../components/notices.js';
import { errorState, skeleton } from '../../components/states.js';
import { statusPill } from '../../components/status.js';
import { api, detailsOf } from '../../lib/api.js';
import { h, uid } from '../../lib/dom.js';
import { exportButtons, reportView } from './report-view.js';

async function mountReports(ctx) {
  const { state } = ctx;
  state.filters ??= {};
  const notices = noticeSlot();
  const base = uid('report');
  let view = null;
  let definitions = [];

  ctx.setHeader({ title: 'Reports' });
  ctx.main.replaceChildren(skeleton({ rows: 8, label: 'Loading the reports' }));
  try {
    definitions = (await api.reports.list()).filter((definition) => definition.group === 'reports');
  } catch (error) {
    if (ctx.isCurrent()) ctx.main.replaceChildren(errorState({ title: 'Could not load the reports', details: detailsOf(error), onRetry: () => mountReports(ctx) }));
    return;
  }
  if (!ctx.isCurrent()) return;
  ctx.setHeader({ title: 'Reports', actions: exportButtons(() => view.request(), notices) });

  const pane = h('div', { class: 'reports__pane', role: 'tabpanel', tabindex: '-1' });
  const buttons = definitions.map((definition) => h('button', {
    class: 'reports__item', type: 'button', role: 'tab', id: `${base}-${definition.key}`, onClick: () => open(definition),
  }, definition.title));

  function open(definition, { focus = false } = {}) {
    state.key = definition.key;
    definitions.forEach((each, index) => {
      const on = each === definition;
      buttons[index].setAttribute('aria-selected', String(on));
      buttons[index].tabIndex = on ? 0 : -1;
      if (on && focus) buttons[index].focus();
    });
    pane.setAttribute('aria-labelledby', `${base}-${definition.key}`);
    notices.clear();
    state.filters[definition.key] ??= {};
    view = reportView(ctx, { definition, state: state.filters[definition.key] });
    pane.replaceChildren(
      h('div', { class: 'reports__title' }, h('h2', null, definition.title), definition.isEstimate ? statusPill('Estimated', 'info') : null, h('span', { class: 'is-muted' }, definition.description)),
      view.el);
    return view.load();
  }

  const list = h('div', { class: 'reports__list panel', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Reports' }, buttons);
  list.addEventListener('keydown', (event) => {
    const index = buttons.indexOf(document.activeElement);
    const next = { ArrowDown: (index + 1) % buttons.length, ArrowUp: (index - 1 + buttons.length) % buttons.length, Home: 0, End: buttons.length - 1 }[event.key];
    if (index < 0 || next === undefined) return;
    event.preventDefault();
    open(definitions[next], { focus: true });
  });

  ctx.main.replaceChildren(h('div', { class: 'list-page' }, notices.el, h('div', { class: 'reports' }, list, pane)));
  ctx.shortcuts.set('find', () => view.focusSearch());
  ctx.on('data-changed', () => view.load({ silent: true }));
  ctx.on('day-changed', () => view.load({ silent: true }));
  const wanted = ctx.query?.report ?? state.key;
  await open(definitions.find((definition) => definition.key === wanted) ?? definitions[0]);
}

export const routes = [{ path: '/reports', title: 'Reports', mount: mountReports }];
