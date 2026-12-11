/** Tooltips for icon buttons, truncated text and disabled reasons. Never for required information. */
import { h, uid } from '../lib/dom.js';

let tip = null;
let timer = 0;
let owner = null;

function ensureTip() {
  if (!tip) {
    tip = h('div', { class: 'tooltip', role: 'tooltip', id: uid('tooltip'), hidden: true });
    document.body.append(tip);
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hideTip(); }, true);
    window.addEventListener('scroll', hideTip, true);
  }
  return tip;
}

function showTip(target, text) {
  const element = ensureTip();
  element.textContent = text;
  element.hidden = false;
  const box = target.getBoundingClientRect();
  const width = element.offsetWidth;
  const left = Math.min(Math.max(8, box.left + box.width / 2 - width / 2), window.innerWidth - width - 8);
  const below = box.bottom + 6 + element.offsetHeight < window.innerHeight;
  element.style.left = `${left}px`;
  element.style.top = `${below ? box.bottom + 6 : box.top - element.offsetHeight - 6}px`;
  owner = target;
  target.setAttribute('aria-describedby', element.id);
}

export function hideTip() {
  clearTimeout(timer);
  if (tip) tip.hidden = true;
  owner?.removeAttribute('aria-describedby');
  owner = null;
}

/** Shows `text` after 400 ms of hover (charts: at once), or at once on keyboard focus. `text` may be a function. */
export function attachTooltip(target, text, { onlyWhenTruncated = false, delay = 400 } = {}) {
  const read = () => (typeof text === 'function' ? text() : text);
  const arm = (delay) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (onlyWhenTruncated && target.scrollWidth <= target.clientWidth) return;
      const value = read();
      if (value) showTip(target, value);
    }, delay);
  };
  target.addEventListener('mouseenter', () => arm(delay));
  target.addEventListener('focus', () => { if (target.matches(':focus-visible')) arm(0); });
  target.addEventListener('mouseleave', hideTip);
  target.addEventListener('blur', hideTip);
  target.addEventListener('click', hideTip);
  return target;
}
