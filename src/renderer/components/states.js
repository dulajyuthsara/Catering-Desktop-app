/** Empty, loading and error states. Every list and panel uses these three. */
import { h, icon, uid } from '../lib/dom.js';
import { button } from './buttons.js';

/** "No bookings yet" + one line of help + the first action. Not a hero. */
export function emptyState({ icon: iconName = 'inbox', title, text, action }) {
  return h('div', { class: 'empty' },
    h('span', { class: 'empty__icon' }, icon(iconName, { size: 32 })),
    h('h3', { class: 'empty__title' }, title),
    text ? h('p', { class: 'empty__text' }, text) : null,
    action ? button({ label: action.label, icon: action.icon, variant: 'primary', onClick: action.onClick }) : null);
}

/** Grey bars in the real layout. Shown only after 200 ms, so quick loads do not flash. */
export function skeleton({ rows = 3, label = 'Loading', className = '' } = {}) {
  const element = h('div', { class: ['skeleton', 'is-pending', className], 'aria-busy': 'true' },
    h('span', { class: 'sr-only', role: 'status' }, label),
    Array.from({ length: rows }, (_, index) => h('div', { class: 'skeleton__bar', style: { width: `${92 - (index % 3) * 14}%` } })));
  setTimeout(() => element.classList.remove('is-pending'), 200);
  return element;
}

/** Skeleton table rows, 8 by default. */
export function skeletonRows(columns, rows = 8) {
  const fragment = document.createDocumentFragment();
  for (let row = 0; row < rows; row += 1) {
    fragment.append(h('tr', { class: 'skeleton-row is-pending' },
      Array.from({ length: columns }, (_, column) => h('td', null,
        h('div', { class: 'skeleton__bar', style: { width: `${column === 0 ? 70 : 45 + ((row + column) % 4) * 12}%` } })))));
  }
  setTimeout(() => fragment.childNodes.forEach(() => {}), 0);
  const rowsList = [...fragment.childNodes];
  setTimeout(() => rowsList.forEach((element) => element.classList.remove('is-pending')), 200);
  return fragment;
}

/**
 * "Could not load bookings. Your data is safe. Nothing was changed." with Try again and Show details.
 * `details` is the technical text for TriVista Labs, never the main message.
 */
export function errorState({ title, message = 'Your data is safe. Nothing was changed.', details, onRetry }) {
  const detailsId = uid('details');
  const detailsBox = h('pre', { class: 'error-state__details', id: detailsId, hidden: true }, details ?? '');
  const retry = onRetry ? button({ label: 'Try again', variant: 'primary', onClick: onRetry }) : null;
  const toggle = details
    ? button({
      label: 'Show details', variant: 'quiet', 'aria-expanded': 'false', 'aria-controls': detailsId,
      onClick: () => {
        detailsBox.hidden = !detailsBox.hidden;
        toggle.setAttribute('aria-expanded', String(!detailsBox.hidden));
        toggle.querySelector('.btn__label').textContent = detailsBox.hidden ? 'Show details' : 'Hide details';
      },
    })
    : null;
  const element = h('div', { class: 'error-state', role: 'alert' },
    h('span', { class: 'error-state__icon' }, icon('circle-alert', { size: 24 })),
    h('h3', { class: 'error-state__title' }, title),
    h('p', { class: 'error-state__text' }, message),
    h('div', { class: 'error-state__actions' }, retry, toggle),
    detailsBox);
  queueMicrotask(() => retry?.focus({ preventScroll: true }));
  return element;
}
