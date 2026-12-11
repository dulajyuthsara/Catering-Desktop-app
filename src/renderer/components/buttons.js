/** Buttons. One primary per view. Never disable Save: let the click show every problem. */
import { h, icon } from '../lib/dom.js';
import { attachTooltip } from './tooltip.js';

/**
 * @param {{label: string, icon?: string, variant?: 'primary'|'secondary'|'quiet'|'danger'|'danger-outline',
 *   size?: 'sm'|'lg', onClick?: (event: Event) => any, type?: string, title?: string, href?: string,
 *   disabledReason?: string, shortcut?: string}} options
 */
export function button({
  label, icon: iconName, variant = 'secondary', size, onClick, type = 'button', title, disabledReason, className = '',
  ...rest
}) {
  const classes = ['btn', `btn--${variant}`, size ? `btn--${size}` : '', className];
  const element = h('button', { class: classes, type, ...rest },
    iconName ? h('span', { class: 'btn__icon' }, icon(iconName)) : null,
    h('span', { class: 'btn__label' }, label));
  element.dataset.label = label;
  if (onClick) {
    element.addEventListener('click', (event) => {
      if (element.getAttribute('aria-busy') === 'true' || element.getAttribute('aria-disabled') === 'true') {
        event.preventDefault();
        return;
      }
      onClick(event);
    });
  }
  if (disabledReason) disable(element, disabledReason);
  else if (title) attachTooltip(element, title);
  return element;
}

/** Disabled only when the action is impossible, and the tooltip says why. Stays focusable. */
export function disable(element, reason) {
  element.setAttribute('aria-disabled', 'true');
  element.classList.add('is-disabled');
  attachTooltip(element, reason);
  element.dataset.reason = reason;
}

const savedIcons = new WeakMap();

/**
 * Loading state: spinner replaces the icon, the label becomes "Saving...", the width stays fixed,
 * and clicks are ignored (the double-submit guard).
 */
export function setBusy(element, busy, busyLabel = 'Saving...') {
  if (busy === (element.getAttribute('aria-busy') === 'true')) return;
  const labelElement = element.querySelector('.btn__label');
  let slot = element.querySelector('.btn__icon');
  if (busy) {
    element.style.minWidth = element.offsetWidth + 'px';
    element.setAttribute('aria-busy', 'true');
    if (!slot) {
      slot = h('span', { class: 'btn__icon' });
      element.prepend(slot);
    }
    savedIcons.set(element, [...slot.childNodes]);
    slot.replaceChildren(icon('loader-circle', { className: 'spin' }));
    labelElement.textContent = busyLabel;
  } else {
    element.removeAttribute('aria-busy');
    element.style.minWidth = '';
    const original = savedIcons.get(element) ?? [];
    if (original.length > 0) slot.replaceChildren(...original); else slot?.remove();
    labelElement.textContent = element.dataset.label;
  }
}

/** 32x32 icon-only button for universal actions: close, row menu, clear, calendar. Always labelled. */
export function iconButton({ icon: iconName, label, onClick, danger = false, size = 16, className = '', ...rest }) {
  const element = h('button', {
    class: ['icon-btn', danger ? 'icon-btn--danger' : '', className], type: 'button', 'aria-label': label, ...rest,
  }, icon(iconName, { size }));
  if (onClick) element.addEventListener('click', onClick);
  attachTooltip(element, label);
  return element;
}
