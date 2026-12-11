/** Banners: persistent messages at the top of the content or the affected panel. */
import { h, icon, uid } from '../lib/dom.js';
import { iconButton } from './buttons.js';

const ICONS = { info: 'info', success: 'circle-check', warning: 'triangle-alert', danger: 'circle-alert' };

/**
 * @param {{tone?: 'info'|'success'|'warning'|'danger', title?: string, text?: string|Node, children?: Node[],
 *   action?: {label: string, onClick: () => void}, dismissible?: boolean}} options
 */
export function banner({ tone = 'info', title, text, children = [], action, dismissible = false, onDismiss }) {
  const element = h('div', {
    class: ['banner', `banner--${tone}`], role: tone === 'danger' ? 'alert' : 'status', tabindex: '-1', id: uid('banner'),
  },
  h('span', { class: 'banner__icon' }, icon(ICONS[tone])),
  h('div', { class: 'banner__body' },
    title ? h('strong', { class: 'banner__title' }, title, text ? ' ' : '') : null,
    text ?? null, ...children),
  action ? h('button', { class: 'btn btn--quiet btn--sm banner__action', type: 'button', onClick: action.onClick }, action.label) : null,
  dismissible ? iconButton({ icon: 'x', label: 'Dismiss', onClick: () => { element.remove(); onDismiss?.(); } }) : null);
  return element;
}

/** After a failed save focus moves to the banner so a screen reader reads it. */
export function focusBanner(element) {
  element.scrollIntoView?.({ block: 'nearest' });
  element.focus({ preventScroll: true });
}
