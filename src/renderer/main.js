/** Entry point: ask the main process what to show first, then show setup, sign-in, recovery or the program. */
import { button } from './components/buttons.js';
import { errorState } from './components/states.js';
import { api } from './lib/api.js';
import { h } from './lib/dom.js';
import { setSession } from './lib/session.js';
import { renderRecovery } from './screens/recovery.js';
import { renderSetup } from './screens/setup.js';
import { renderSignIn } from './screens/sign-in.js';
import { mountShell } from './shell/shell.js';

const root = document.getElementById('app');

export async function start() {
  const result = await api.raw('app', 'bootstrap', {});
  if (!result.ok) {
    root.replaceChildren(h('div', { class: 'fullscreen' }, h('div', { class: 'center-card center-card--md' }, errorState({
      title: 'The program could not start', message: result.error?.message ?? 'Close the program and open it again.',
      details: JSON.stringify(result.error ?? {}), onRetry: start,
    }))));
    return;
  }
  const data = result.data;
  setSession(data);
  switch (data.mode) {
    case 'setup': renderSetup(root, { onDone: start }); break;
    case 'choose_operator':
    case 'sign_in': renderSignIn(root, { data, onDone: start }); break;
    case 'recovery':
    case 'locked': renderRecovery(root, { data, onRetry: start }); break;
    default: mountShell(root);
  }
}

window.addEventListener('unhandledrejection', (event) => { console.error(event.reason); });
start().catch((error) => {
  console.error(error);
  root.replaceChildren(h('div', { class: 'unsupported' }, h('p', null, 'The program could not start.'), button({ label: 'Try again', variant: 'primary', onClick: () => window.location.reload() })));
});
