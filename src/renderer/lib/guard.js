/**
 * Unsaved-changes guard. Forms register a function that says whether they hold unsaved input.
 * Leaving a page, and closing the window, both ask first ("Leave without saving?").
 * The main process is told when the state flips, so it can ask before the window closes.
 */
import { confirmLeave } from '../components/dialog.js';
import { api, onEvent } from './api.js';

const checkers = new Set();
let reported = false;

export const isDirty = () => [...checkers].some((check) => check());

/** Returns the function that removes the guard. */
export function registerGuard(check) {
  checkers.add(check);
  return () => { checkers.delete(check); refreshGuard(); };
}

/** Call after any change to a form's input or after a save. */
export function refreshGuard() {
  const dirty = isDirty();
  if (dirty === reported) return;
  reported = dirty;
  api.raw('app', 'setUnsaved', { unsaved: dirty });
}

/** Resolves true when it is fine to leave. */
export async function canLeave() {
  if (!isDirty()) return true;
  return confirmLeave();
}

/** The window is closing while a form holds input: ask, and only then let it close. */
export function listenForClose() {
  // The main process asks only if it was told. A page need not remember to tell it: any input or key may have changed a form.
  for (const type of ['input', 'change', 'click', 'keyup']) document.addEventListener(type, () => setTimeout(refreshGuard));
  return onEvent('close-requested', async () => {
    if (!isDirty() || await confirmLeave()) {
      checkers.clear();
      reported = false;
      await api.raw('app', 'allowClose', {});
    }
  });
}
