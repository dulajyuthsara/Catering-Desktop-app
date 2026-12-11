/** Success toasts only. Errors never use toasts (they stay on screen, beside the problem). */
import { h, icon } from '../lib/dom.js';
import { iconButton } from './buttons.js';

let region = null;
const MAX = 3;

function ensureRegion() {
  if (!region) {
    region = h('div', { class: 'toast-region', 'aria-live': 'polite', 'aria-atomic': 'false' });
    document.body.append(region);
  }
  return region;
}

/** toast('Payment of LKR 25,000.00 recorded for BK-1042.', { action: { label: 'Record payment', onClick } }) */
export function toast(text, { action } = {}) {
  const host = ensureRegion();
  let timer = 0;
  let remaining = 6000;
  let started = 0;
  const element = h('div', { class: 'toast', role: 'status', tabindex: '-1' },
    h('span', { class: 'toast__icon' }, icon('circle-check')),
    h('span', { class: 'toast__text' }, text),
    action ? h('button', { class: 'btn btn--quiet btn--sm', type: 'button', onClick: () => { dismiss(); action.onClick(); } }, action.label) : null,
    iconButton({ icon: 'x', label: 'Dismiss', onClick: () => dismiss() }));
  const dismiss = () => { clearTimeout(timer); element.remove(); };
  const start = () => { started = Date.now(); timer = setTimeout(dismiss, remaining); };
  const pause = () => { clearTimeout(timer); remaining = Math.max(1500, remaining - (Date.now() - started)); };
  element.addEventListener('mouseenter', pause);
  element.addEventListener('focusin', pause);
  element.addEventListener('mouseleave', start);
  element.addEventListener('focusout', start);
  element.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); dismiss(); } });
  host.append(element);
  while (host.children.length > MAX) host.firstElementChild.remove();
  start();
  return { dismiss };
}
