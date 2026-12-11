/**
 * Dialogs, confirm dialogs and the side drawer.
 * Focus is trapped, the rest of the program is made inert, Esc closes (asking first if something was typed),
 * and focus returns to the button that opened it. The backdrop never closes a dialog.
 */
import { clear, FOCUSABLE, focusableIn, h, uid } from '../lib/dom.js';
import { button, iconButton } from './buttons.js';

const stack = [];

export const isDialogOpen = () => stack.length > 0;

function setInert(on) {
  const root = document.getElementById('app');
  if (root) root.toggleAttribute('inert', on);
}

/**
 * @param {{title: string, size?: 'sm'|'md'|'lg', drawer?: boolean, body: Node|Node[], footer?: Node[],
 *   dirty?: () => boolean, onClose?: (result: any) => void, onSubmit?: (event: SubmitEvent) => void,
 *   initialFocus?: string|HTMLElement, closeLabel?: string, closable?: boolean}} options
 */
export function openDialog({
  title, size = 'md', drawer = false, body, footer = [], dirty = () => false, onClose, onSubmit, initialFocus, closable = true,
}) {
  const opener = document.activeElement;
  const titleId = uid('dialog-title');
  const bodyElement = h('div', { class: 'dialog__body' }, body);
  const footElement = h('div', { class: 'dialog__foot' }, footer);
  const prompt = h('div', { class: 'dialog__discard', role: 'alert', hidden: true });
  const closeButton = closable
    ? iconButton({ icon: 'x', label: 'Close', size: 16, className: 'icon-btn--lg', onClick: () => requestClose() })
    : null;
  const tag = onSubmit ? 'form' : 'div';
  const element = h(tag, {
    class: ['dialog', drawer ? 'drawer' : `dialog--${size}`], role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId,
    novalidate: onSubmit ? '' : undefined,
  },
  h('div', { class: 'dialog__head' }, h('h2', { class: 'dialog__title', id: titleId }, title), closeButton),
  bodyElement, prompt, footElement);
  if (onSubmit) element.addEventListener('submit', (event) => { event.preventDefault(); onSubmit(event); });
  const scrim = h('div', { class: ['scrim', drawer ? 'scrim--drawer' : ''] }, element);
  let closed = false;
  let resolveClosed;
  const closedPromise = new Promise((resolve) => { resolveClosed = resolve; });

  function close(result) {
    if (closed) return;
    closed = true;
    const index = stack.indexOf(api);
    if (index >= 0) stack.splice(index, 1);
    scrim.remove();
    setInert(stack.length > 0 && !stack.at(-1).drawerOnly ? true : false);
    // Only the top dialog was ever interactive, so the one under it becomes reachable again.
    if (stack.length > 0) stack.at(-1).scrim.removeAttribute('inert');
    if (opener && document.contains(opener)) opener.focus();
    onClose?.(result);
    resolveClosed(result);
  }

  /** Esc and the x button. If the person typed something, ask before throwing it away. */
  function requestClose() {
    if (!closable) return;
    if (dirty() && prompt.hidden) {
      const keep = button({ label: 'Keep editing', variant: 'primary', size: 'sm', onClick: () => { prompt.hidden = true; clear(prompt); first?.focus(); } });
      const discard = button({ label: 'Discard changes', variant: 'secondary', size: 'sm', onClick: () => close(undefined) });
      prompt.replaceChildren(h('span', { class: 'dialog__discard-text' }, 'Discard what you typed?'), keep, discard);
      prompt.hidden = false;
      keep.focus();
      return;
    }
    if (!prompt.hidden) { prompt.hidden = true; clear(prompt); first?.focus(); return; }
    close(undefined);
  }

  let first = null;
  const api = {
    element, scrim, body: bodyElement, footer: footElement, close, requestClose, closed: closedPromise,
    setFooter: (nodes) => footElement.replaceChildren(...nodes),
    drawerOnly: false,
    focusFirst() { (first = pickFocus())?.focus(); },
  };

  function pickFocus() {
    if (typeof initialFocus === 'string') return element.querySelector(initialFocus);
    if (initialFocus instanceof HTMLElement) return initialFocus;
    return bodyElement.querySelector('input:not([type=hidden]):not([disabled]), select, textarea, button:not(.icon-btn)')
      ?? footElement.querySelector('button') ?? closeButton;
  }

  scrim.addEventListener('keydown', (event) => {
    if (event.isComposing || stack.at(-1) !== api) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
    } else if (event.key === 'Tab') {
      const items = focusableIn(element);
      if (items.length === 0) { event.preventDefault(); return; }
      const [start, end] = [items[0], items.at(-1)];
      if (event.shiftKey && (document.activeElement === start || !element.contains(document.activeElement))) { event.preventDefault(); end.focus(); }
      else if (!event.shiftKey && (document.activeElement === end || !element.contains(document.activeElement))) { event.preventDefault(); start.focus(); }
    }
  });

  if (stack.length > 0) stack.at(-1).scrim.setAttribute('inert', '');
  stack.push(api);
  document.body.append(scrim);
  setInert(true);
  requestAnimationFrame(() => api.focusFirst());
  return api;
}

/**
 * "Not yet" / "Cancel booking". Focus starts on the safe choice, which sits left of the action.
 * Resolves true when the action was chosen.
 */
export function confirmDialog({ title, text, children = [], confirmLabel, cancelLabel = 'Not yet', danger = false }) {
  return new Promise((resolve) => {
    const safe = button({ label: cancelLabel, variant: 'secondary', onClick: () => dialog.close(false) });
    const act = button({ label: confirmLabel, variant: danger ? 'danger' : 'primary', onClick: () => dialog.close(true) });
    const dialog = openDialog({
      title, size: 'sm', body: [h('p', { class: 'dialog__text' }, text), ...children], footer: [safe, act],
      initialFocus: safe, onClose: (result) => resolve(result === true),
    });
  });
}

/** The standard guard for unsaved work (UI document section 8). Resolves true to leave. */
export function confirmLeave() {
  return new Promise((resolve) => {
    const keep = button({ label: 'Keep editing', variant: 'primary', onClick: () => dialog.close(false) });
    const discard = button({ label: 'Discard changes', variant: 'secondary', onClick: () => dialog.close(true) });
    const dialog = openDialog({
      title: 'Leave without saving?', size: 'sm', body: h('p', { class: 'dialog__text' }, 'You have changes that are not saved.'),
      footer: [discard, keep], initialFocus: keep, closable: false, onClose: (result) => resolve(result === true),
    });
    dialog.scrim.addEventListener('keydown', (event) => { if (event.key === 'Escape') dialog.close(false); }, true);
  });
}

/** Right-hand drawer (calendar day list, activity details). */
export const openDrawer = (options) => openDialog({ ...options, drawer: true });

export { FOCUSABLE };
