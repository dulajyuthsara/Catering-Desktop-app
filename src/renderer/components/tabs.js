/** Underline tabs with automatic activation: Left/Right, Home, End. */
import { h, uid } from '../lib/dom.js';

/**
 * @param {{items: {id: string, label: string, count?: number}[], active: string, label: string,
 *   onChange: (id: string, panel: HTMLElement) => void}} options
 */
export function tabs({ items, active, label, onChange }) {
  const base = uid('tabs');
  let current = active;
  const panelElement = h('div', { class: 'tabs__panel', role: 'tabpanel', tabindex: '-1' });
  const buttons = new Map();

  const select = (id, { focus = false } = {}) => {
    current = id;
    for (const [key, element] of buttons) {
      const on = key === id;
      element.setAttribute('aria-selected', String(on));
      element.tabIndex = on ? 0 : -1;
      if (on) panelElement.setAttribute('aria-labelledby', element.id);
    }
    if (focus) buttons.get(id).focus();
    onChange(id, panelElement);
  };

  const list = h('div', { class: 'tabs', role: 'tablist', 'aria-label': label },
    items.map((item) => {
      const countElement = h('span', { class: 'tabs__count' }, item.count === undefined ? '' : String(item.count));
      const element = h('button', {
        class: 'tabs__tab', type: 'button', role: 'tab', id: `${base}-${item.id}`, onClick: () => select(item.id),
      }, item.label, countElement);
      element.addEventListener('keydown', (event) => {
        const ids = items.map((entry) => entry.id);
        const index = ids.indexOf(item.id);
        const target = { ArrowRight: ids[(index + 1) % ids.length], ArrowLeft: ids[(index - 1 + ids.length) % ids.length], Home: ids[0], End: ids.at(-1) }[event.key];
        if (target) { event.preventDefault(); select(target, { focus: true }); }
      });
      buttons.set(item.id, element);
      return element;
    }));

  return {
    el: list, panel: panelElement,
    start: () => select(current),
    current: () => current,
    select,
    setCount(id, count) { buttons.get(id).querySelector('.tabs__count').textContent = String(count); },
  };
}
