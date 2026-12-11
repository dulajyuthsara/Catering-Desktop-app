/** The page header owned by the shell: breadcrumb (detail pages only), title, status row, actions. */
import { h, icon } from '../lib/dom.js';

/**
 * @param {HTMLElement} host
 * @param {{title: string|Node, breadcrumbs?: {label: string, href?: string}[], statusRow?: Node, subtitle?: string,
 *   actions?: Node[]}} spec
 * Exactly one primary button, up to two secondary, the rest in a More menu.
 */
export function renderPageHeader(host, { title, breadcrumbs = [], statusRow, subtitle, actions = [] }) {
  host.classList.toggle('page-header--tall', breadcrumbs.length > 0 || Boolean(statusRow));
  host.replaceChildren(
    h('div', { class: 'page-header__main' },
      breadcrumbs.length > 0
        ? h('nav', { class: 'breadcrumb', 'aria-label': 'Breadcrumb' }, h('ol', null, breadcrumbs.map((crumb, index) => {
          const last = index === breadcrumbs.length - 1;
          return h('li', null,
            last || !crumb.href ? h('span', { 'aria-current': last ? 'page' : undefined }, crumb.label) : h('a', { href: crumb.href }, crumb.label),
            last ? null : icon('chevron-right', { size: 12 }));
        })))
        : null,
      h('div', { class: 'page-header__title-row' },
        h('h1', { class: 'page-header__title truncate', tabindex: '-1' }, title),
        subtitle ? h('span', { class: 'page-header__subtitle' }, subtitle) : null),
      statusRow ?? null),
    h('div', { class: 'page-header__actions' }, actions));
}
