/**
 * The data problem screen (S-07). Plain words, and only safe choices. Restore from a backup is the main
 * action. "Start with empty records" exists only when the records are missing or damaged, is the last and
 * quietest choice, and needs START EMPTY typed. The old files are kept (moved aside), never deleted.
 */
import { banner, focusBanner } from '../components/banner.js';
import { button, setBusy } from '../components/buttons.js';
import { openDialog } from '../components/dialog.js';
import { textField } from '../components/fields.js';
import { api, ApiError } from '../lib/api.js';
import { h, icon } from '../lib/dom.js';
import { recoveryRestore } from './restore-dialog.js';

const PLAIN = {
  DATABASE_MISSING: 'the data file is missing',
  DATABASE_DAMAGED: 'the data file did not pass its safety check',
  DATABASE_NEWER: 'the data file was made by a newer version of the app',
};

export function renderRecovery(root, { data, onRetry }) {
  const problem = data.problem ?? { code: 'UNEXPECTED', message: '' };
  const locked = data.mode === 'locked' || problem.code === 'DATA_IN_USE';
  const status = h('div');
  const details = h('pre', { class: 'error-state__details', hidden: true }, `${problem.code}\n${problem.message ?? ''}`);

  async function run(buttonElement, label, work) {
    setBusy(buttonElement, true, label);
    status.replaceChildren();
    try {
      const result = await work();
      if (result?.mode === 'ready') return; // the main process opens the page again
      if (result?.problem) {
        const element = banner({ tone: 'danger', text: `${result.problem.message ?? 'The records still cannot be opened.'}` });
        status.replaceChildren(element);
        focusBanner(element);
      }
    } catch (error) {
      const element = banner({ tone: error?.code === 'BUSY' ? 'warning' : 'danger', text: error instanceof ApiError ? error.message : 'Something went wrong. Nothing was changed.' });
      status.replaceChildren(element);
      focusBanner(element);
    } finally { setBusy(buttonElement, false); }
  }

  const retry = button({ label: 'Try again', onClick: () => run(retry, 'Trying...', async () => { const out = await api.recovery.retry(); if (out?.mode !== 'ready') onRetry?.(); return out; }) });
  const restore = button({ label: 'Restore from a backup', variant: 'primary', icon: 'hard-drive', onClick: () => recoveryRestore() });
  const detailsButton = button({ label: 'Show details', variant: 'quiet', onClick: () => {
    details.hidden = !details.hidden;
    detailsButton.querySelector('.btn__label').textContent = details.hidden ? 'Show details' : 'Hide details';
    folder.hidden = details.hidden;
  } });
  const folder = button({ label: 'Open the data folder', variant: 'quiet', hidden: true, onClick: () => run(folder, 'Opening...', () => api.recovery.openDataFolder()) });
  const quit = button({ label: 'Close the app', variant: 'quiet', onClick: () => api.raw('recovery', 'quit', {}) });

  const canStartEmpty = ['DATABASE_MISSING', 'DATABASE_DAMAGED'].includes(problem.code);
  const empty = canStartEmpty ? button({ label: 'Start with empty records...', variant: 'quiet', onClick: () => openStartEmpty() }) : null;

  function openStartEmpty() {
    const confirmation = textField({ name: 'confirmation', label: 'Type START EMPTY to continue' });
    const action = button({ label: 'Start with empty records', variant: 'danger', onClick: async () => {
      if (confirmation.get().trim() !== 'START EMPTY') { confirmation.setError('Type START EMPTY in capital letters to continue.'); confirmation.focus(); return; }
      confirmation.setError(null);
      setBusy(action, true, 'Starting...');
      try {
        const out = await api.recovery.startEmpty({ confirmation: 'START EMPTY' });
        if (out?.mode !== 'ready') { dialog.close(); onRetry?.(); } // when it is ready, the main process opens the page again
      } catch (error) {
        setBusy(action, false);
        confirmation.setError(error instanceof ApiError ? error.message : 'Something went wrong. Nothing was changed.');
      }
    } });
    const close = button({ label: 'Not yet', variant: 'secondary', onClick: () => dialog.close() });
    const dialog = openDialog({
      title: 'Start with empty records?', size: 'sm', initialFocus: close,
      body: [
        h('p', { class: 'dialog__text' }, 'Use this only if you have no backup. The program will start with no bookings, payments or stock, and you will set it up again.'),
        banner({ tone: 'info', text: 'The old data files are kept: they are moved aside, not deleted. TriVista Labs can still look at them.' }),
        confirmation.el,
      ],
      footer: [close, action], dirty: () => confirmation.get() !== '',
    });
  }

  const title = locked ? 'The program is already open' : 'The business data could not be opened';
  const lead = locked
    ? 'Another window of this program is using the records. Close it, then try again.'
    : 'Nothing has been deleted or replaced. Your bookings, payments and stock are still in the data file. Please do not reinstall the app.';
  // The folder itself is the problem (network drive, synced folder, no permission): the main process wrote the
  // reason for staff, and a restore needs a usable folder, so it is not offered.
  const folderProblem = String(problem.code ?? '').startsWith('DATA_FOLDER_');
  const found = locked ? null
    : folderProblem && problem.message ? problem.message
      : `Problem found: ${PLAIN[problem.code] ?? 'the data file could not be opened'}.`;

  root.replaceChildren(h('div', { class: 'fullscreen' }, h('div', { class: 'center-card center-card--md' },
    h('section', { class: 'panel', 'aria-labelledby': 'recovery-title' }, h('div', { class: 'panel__body card-body' },
      h('div', { class: 'row', style: { justifyContent: 'center' } }, h('span', { class: 'recovery__icon' }, icon('circle-alert', { size: 32 }))),
      h('h1', { class: 'recovery__title', id: 'recovery-title', tabindex: '-1' }, title),
      h('p', null, lead),
      found ? h('p', { class: 'is-muted' }, found) : null,
      status,
      h('div', { class: 'recovery__actions' }, locked || folderProblem ? null : restore, retry, quit),
      h('div', { class: 'recovery__actions' }, detailsButton, folder),
      details,
      empty ? h('div', { class: 'recovery__actions' }, empty) : null)))));
  document.getElementById('recovery-title')?.focus();
}
