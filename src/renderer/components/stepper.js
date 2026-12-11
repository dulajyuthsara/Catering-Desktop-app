/** Numbered steps. Any step may be visited. Ctrl+Left/Right moves between them. */
import { h, icon } from '../lib/dom.js';

/**
 * @param {{steps: {id: string, label: string}[], current: string, onSelect: (id: string) => void,
 *   vertical?: boolean, label?: string}} options
 * Returns { el, setCurrent(id), setState(id, 'complete'|'warning'|'error'|'') }.
 */
export function stepper({ steps, current, onSelect, vertical = false, label = 'Steps' }) {
  const buttons = new Map();
  const marks = new Map();
  const list = h('ol', { class: ['stepper', vertical ? 'stepper--vertical' : ''], 'aria-label': label },
    steps.map((step, index) => {
      const mark = h('span', { class: 'stepper__mark', 'aria-hidden': 'true' }, String(index + 1));
      const element = h('button', { class: 'stepper__step', type: 'button', onClick: () => onSelect(step.id) }, mark, h('span', { class: 'stepper__label' }, step.label));
      element.addEventListener('keydown', (event) => {
        if (event.ctrlKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
          event.preventDefault();
          const target = steps[index + (event.key === 'ArrowRight' ? 1 : -1)];
          if (target) { onSelect(target.id); buttons.get(target.id).focus(); }
        }
      });
      buttons.set(step.id, element);
      marks.set(step.id, { mark, index });
      return h('li', null, element);
    }));
  const states = new Map();
  const paint = (id) => {
    const { mark, index } = marks.get(id);
    const state = states.get(id) ?? '';
    const element = buttons.get(id);
    element.classList.toggle('is-complete', state === 'complete');
    element.classList.toggle('is-error', state === 'error');
    element.classList.toggle('is-warning', state === 'warning');
    mark.replaceChildren(state === 'complete' ? icon('check', { size: 14 }) : state === 'error' ? icon('circle-alert', { size: 14 }) : state === 'warning' ? icon('triangle-alert', { size: 14 }) : String(index + 1));
    if (state === 'complete') element.dataset.state = 'Done'; else if (state === 'error') element.dataset.state = 'Needs attention'; else if (state === 'warning') element.dataset.state = 'Check'; else delete element.dataset.state;
    element.setAttribute('aria-label', `Step ${index + 1}: ${steps[index].label}${state === 'complete' ? ', done' : state === 'error' ? ', needs attention' : state === 'warning' ? ', has a warning' : ''}`);
  };
  const setCurrent = (id) => {
    for (const [key, element] of buttons) {
      element.classList.toggle('is-current', key === id);
      if (key === id) element.setAttribute('aria-current', 'step'); else element.removeAttribute('aria-current');
    }
  };
  steps.forEach((step) => paint(step.id));
  setCurrent(current);
  return {
    el: list, setCurrent,
    setState(id, state) { states.set(id, state); paint(id); },
  };
}
