/** Menus: row actions, the operator list, "More". Keyboard: arrows, Home, End, type-ahead, Enter, Esc. */
import { h, icon } from '../lib/dom.js';
import { iconButton } from './buttons.js';
import { hideTip } from './tooltip.js';

let open = null;

export function closeMenu({ restoreFocus = true } = {}) {
  if (!open) return;
  const { element, trigger, cleanup } = open;
  open = null;
  cleanup();
  element.remove();
  trigger?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) trigger?.focus();
}

/**
 * items: { label, icon?, onSelect, danger?, disabled?, reason?, checked?, separator?, heading? }
 * `checked` (true/false) makes a radio-style item.
 */
export function openMenu(trigger, items, { align = 'start', direction = 'auto', label = 'Actions' } = {}) {
  closeMenu({ restoreFocus: false });
  hideTip();
  const buttons = [];
  const element = h('div', { class: 'menu', role: 'menu', 'aria-label': label });
  for (const item of items) {
    if (item.separator) { element.append(h('div', { class: 'menu__sep', role: 'separator' })); continue; }
    if (item.heading) { element.append(h('div', { class: 'menu__heading', role: 'presentation' }, item.heading)); continue; }
    const radio = typeof item.checked === 'boolean';
    const entry = h('button', {
      class: ['menu__item', item.danger ? 'menu__item--danger' : '', item.disabled ? 'is-disabled' : ''],
      type: 'button', role: radio ? 'menuitemradio' : 'menuitem', tabindex: '-1',
      'aria-checked': radio ? String(item.checked) : undefined,
      'aria-disabled': item.disabled ? 'true' : undefined,
    },
    radio ? h('span', { class: 'menu__check' }, item.checked ? icon('check') : null) : (item.icon ? icon(item.icon) : h('span', { class: 'menu__check' })),
    h('span', { class: 'menu__text' }, item.label),
    item.reason && item.disabled ? h('span', { class: 'menu__reason' }, item.reason) : null);
    entry.addEventListener('click', () => {
      if (item.disabled) return;
      closeMenu();
      item.onSelect?.();
    });
    buttons.push(entry);
    element.append(entry);
  }
  document.body.append(element);
  trigger.setAttribute('aria-expanded', 'true');

  const place = () => {
    const box = trigger.getBoundingClientRect();
    const width = Math.max(element.offsetWidth, 200);
    element.style.minWidth = `${width}px`;
    const left = align === 'end' ? box.right - width : box.left;
    element.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
    const room = window.innerHeight - box.bottom - 8;
    const up = direction === 'up' || (direction === 'auto' && room < element.offsetHeight && box.top > room);
    element.style.maxHeight = `${Math.max(120, (up ? box.top : room) - 8)}px`;
    element.style.top = up ? `${Math.max(8, box.top - element.offsetHeight - 4)}px` : `${box.bottom + 4}px`;
  };
  place();

  const focusAt = (index) => buttons[(index + buttons.length) % buttons.length]?.focus();
  const onKey = (event) => {
    if (event.isComposing) return;
    const index = buttons.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') { event.preventDefault(); focusAt(index + 1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); focusAt(index < 0 ? -1 : index - 1); }
    else if (event.key === 'Home') { event.preventDefault(); focusAt(0); }
    else if (event.key === 'End') { event.preventDefault(); focusAt(-1); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu(); }
    else if (event.key === 'Tab') closeMenu({ restoreFocus: false });
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      const typed = event.key.toLowerCase();
      const start = index + 1;
      const order = [...buttons.slice(start), ...buttons.slice(0, start)];
      order.find((button) => button.textContent.trim().toLowerCase().startsWith(typed))?.focus();
    }
  };
  const onOutside = (event) => { if (!element.contains(event.target) && !trigger.contains(event.target)) closeMenu({ restoreFocus: false }); };
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onOutside, true);
  window.addEventListener('blur', onOutside);
  const cleanup = () => {
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('blur', onOutside);
  };
  open = { element, trigger, cleanup };
  (buttons.find((button) => button.getAttribute('aria-checked') === 'true') ?? buttons[0])?.focus();
  return { close: closeMenu };
}

/** The ellipsis button at the end of a table row. */
export function rowMenuButton(label, getItems) {
  const trigger = iconButton({ icon: 'ellipsis', label, 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
  trigger.classList.add('row-menu');
  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    if (open?.trigger === trigger) closeMenu(); else openMenu(trigger, getItems(), { align: 'end', label });
  });
  return trigger;
}
