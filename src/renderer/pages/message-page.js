/** The plain page for an address that does not exist, or for a page that could not start. */
import { emptyState, errorState } from '../components/states.js';
import { h } from '../lib/dom.js';

export function renderMessage(main, { unknown, error }, { retry, goHome }) {
  main.replaceChildren(h('div', { class: 'stretch' }, unknown
    ? emptyState({
      icon: 'circle-alert', title: 'This page does not exist', text: 'The address may be old. Go back to the Dashboard.',
      action: { label: 'Open Dashboard', onClick: goHome },
    })
    : errorState({ title: 'Could not open this page', details: String(error?.stack ?? error ?? ''), onRetry: retry })));
}
