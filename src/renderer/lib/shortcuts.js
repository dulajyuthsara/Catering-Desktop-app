/**
 * The complete shortcut list (UI document section 10): Ctrl+N, Ctrl+S, Ctrl+F, Ctrl+B, Esc.
 * A page registers what Ctrl+N, Ctrl+S and Ctrl+F do for it through ctx.shortcuts.
 * All are ignored while typing with an input method (event.isComposing).
 */
import { isDialogOpen } from '../components/dialog.js';

const handlers = new Map();
let toggleSidebar = () => {};

export const shortcuts = {
  /** shortcuts.set('new', fn): 'new' | 'save' | 'find'. Returns a function that removes it. */
  set(name, fn) {
    handlers.set(name, fn);
    return () => { if (handlers.get(name) === fn) handlers.delete(name); };
  },
  clear() { handlers.clear(); },
};

const KEYS = { n: 'new', s: 'save', f: 'find' };

export function installShortcuts({ onToggleSidebar }) {
  toggleSidebar = onToggleSidebar ?? toggleSidebar;
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || !event.ctrlKey || event.altKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    if (key === 'b') {
      event.preventDefault();
      toggleSidebar();
      return;
    }
    const name = KEYS[key];
    if (!name || isDialogOpen()) return;
    const run = handlers.get(name);
    if (run) {
      event.preventDefault();
      run();
    }
  });
}
