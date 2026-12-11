/**
 * Restore (SCREENS 22, S-07): choose a backup, see what it holds beside what is here now, type RESTORE, wait.
 * Restoring replaces ALL records. The main process makes a safety copy first and puts the old records back if anything
 * fails, so this dialog only says so and never decides. The page reloads by itself after a successful restore.
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { textField } from '../../components/fields.js';
import { definitionList } from '../../components/panel.js';
import { stepper } from '../../components/stepper.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { createForm } from '../../lib/form.js';
import { count, money } from '../../lib/format.js';
import { KIND, size, when } from './shared.js';

const STEPS = [{ id: 'choose', label: 'Choose' }, { id: 'check', label: 'Check' }, { id: 'confirm', label: 'Confirm' }, { id: 'result', label: 'Restore' }];

/** Both sides come from the same totals in the main process. An older backup may lack one of them. */
const COMPARED = [
  ['Customers', (figures) => figures.counts.customers, count],
  ['Bookings, also drafts and cancelled', (figures) => figures.counts.bookings, count],
  ['Invoices', (figures) => figures.counts.invoices, count],
  ['Money received, less refunds', (figures) => figures.netReceivedCents, money],
  ['Expenses', (figures) => figures.expensesCents, money],
  ['Equipment owned, in units', (figures) => figures.unitsOwned, count],
];

function comparison(figures, now) {
  const rows = COMPARED.map(([label, read, format]) => [label, ...[figures, now].map((side) => (read(side) === undefined ? '-' : format(read(side))))]);
  return h('div', { class: 'table-scroll' }, h('table', { class: 'table table--compact', 'aria-label': 'This backup compared with now' },
    h('thead', null, h('tr', null, h('th', null, ''), h('th', { class: 'num' }, 'In this backup'), h('th', { class: 'num' }, 'Now'))),
    h('tbody', null, rows.map(([label, inBackup, current]) => h('tr', null, h('th', { scope: 'row' }, label), h('td', { class: 'num' }, inBackup), h('td', { class: 'num' }, current))))));
}

/** @param {{chosen?: {token: string, inspection?: object}, onClosed?: () => void}} options  `chosen` skips the first step */
export function openRestoreFlow({ chosen = null } = {}) {
  let token = null;
  let inspection = null;
  let busy = false;
  // Only the newest check may show its result: what is on screen must be the backup that would be restored.
  let latest = 0;
  const rail = stepper({ steps: STEPS, current: 'choose', vertical: true, label: 'Restore steps', onSelect: (id) => { if (!busy && id === 'choose') go('choose'); } });
  const panes = Object.fromEntries(STEPS.map((step) => [step.id, h('div', { class: 'restore-pane', hidden: true })]));
  const dialog = openDialog({
    title: 'Restore from a backup', size: 'lg', closable: false,
    body: h('div', { class: 'restore-layout' }, rail.el, h('div', { class: 'restore-body' }, ...Object.values(panes))),
  });
  // Esc closes the steps before the restore starts. While it runs nothing may interrupt it.
  dialog.scrim.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); if (!busy) dialog.close(); } }, true);
  const close = button({ label: 'Close', onClick: () => dialog.close() });

  function go(id) {
    if (id === 'choose') latest += 1; // a check that is still running belongs to a choice that was left
    for (const [key, pane] of Object.entries(panes)) pane.hidden = key !== id;
    rail.setCurrent(id);
    STEPS.slice(0, STEPS.findIndex((step) => step.id === id)).forEach((step) => rail.setState(step.id, 'complete'));
    return id;
  }

  // ---- 1. Choose
  const choices = h('div', { class: 'backup-choices', role: 'radiogroup', 'aria-label': 'Backups on this computer' });
  const chooseProblem = h('div');
  const pick = (entry) => { token = entry.token; };
  async function listBackups() {
    try {
      const found = (await api.backup.available()).filter((entry) => entry.location === 'local');
      choices.replaceChildren(...(found.length === 0 ? [h('p', { class: 'form-note' }, 'No backups on this computer yet. Choose a backup file instead.')]
        : found.map((entry) => h('label', { class: 'check' },
          h('input', { type: 'radio', name: 'backup', value: entry.token, onChange: () => pick(entry) }),
          h('span', { class: 'check__text' }, `${when(entry.createdAt)} `, h('span', { class: 'is-muted' }, `${KIND[entry.trigger] ?? ''} ${size(entry.sizeBytes)}`.trim()))))));
    } catch (error) { choices.replaceChildren(banner({ tone: 'danger', text: `${messageOf(error)} Nothing was changed.` })); }
  }
  async function chooseFile() {
    chooseProblem.replaceChildren();
    try {
      const file = await api.backup.chooseFile();
      if (!file) return;
      ({ token, inspection } = { token: file.token, inspection: file.inspection });
      await check();
    } catch (error) { chooseProblem.replaceChildren(banner({ tone: 'danger', text: `${messageOf(error)} Nothing was changed.` })); }
  }
  const next1 = button({ label: 'Next', variant: 'primary', onClick: async () => {
    if (!token) { chooseProblem.replaceChildren(banner({ tone: 'warning', text: 'Choose a backup from the list, or choose a backup file.' })); return; }
    inspection = null;
    await check();
  } });
  panes.choose.append(h('p', { class: 'dialog__text' }, 'Choose the backup to go back to. It is checked before anything is replaced.'), choices, chooseProblem,
    h('div', { class: 'restore-actions' }, button({ label: 'Choose a backup file...', icon: 'folder-open', onClick: chooseFile }), h('span', { class: 'spacer' }), close, next1));

  // ---- 2. Check
  const checkBody = h('div', { class: 'stack' });
  const closeConfirm = button({ label: 'Close', onClick: () => dialog.close() });
  const next2 = button({ label: 'Next', variant: 'primary', onClick: () => { go('confirm'); closeConfirm.focus(); } });
  panes.check.append(checkBody, h('div', { class: 'restore-actions' }, h('span', { class: 'spacer' }), button({ label: 'Back', onClick: () => go('choose') }), next2));
  async function check() {
    const mine = (latest += 1);
    go('check');
    checkBody.replaceChildren(h('p', { class: 'form-note', role: 'status' }, 'Checking the backup...'));
    next2.hidden = true;
    try {
      const found = inspection ?? await api.backup.inspect({ token });
      const now = found.figures ? await api.backup.currentFigures() : null;
      if (mine !== latest) return;
      inspection = found;
      const ok = inspection.restorable;
      checkBody.replaceChildren(
        ok ? banner({ tone: 'success', text: 'This backup passed its check and can be restored.' })
          : banner({ tone: 'danger', title: 'This backup cannot be used.', text: `${inspection.reason ?? 'It did not pass its check.'} Choose another backup.` }),
        ...(inspection.warnings?.length ? [banner({ tone: 'warning', text: 'Some totals in this backup do not agree with each other. It can still be restored.' })] : []),
        definitionList([['Made on', when(inspection.createdAt)], ['Kind', KIND[inspection.trigger]], ['Size', size(inspection.sizeBytes)], ['Program version', inspection.appVersion], ['Data version', inspection.schemaVersion ? String(inspection.schemaVersion) : null], ['File check', ok ? 'Passed' : 'Failed']]),
        ...(inspection.figures && now ? [comparison(inspection.figures, now)] : []));
      next2.hidden = !ok;
      (ok ? next2 : checkBody.querySelector('button') ?? close).focus?.();
    } catch (error) { if (mine === latest) checkBody.replaceChildren(banner({ tone: 'danger', text: `${messageOf(error)} Nothing was changed.` })); }
  }

  // ---- 3. Confirm, 4. Result
  const confirm = textField({ name: 'confirmation', label: 'Type RESTORE to continue', required: 'Type RESTORE to continue.', validate: (value) => (value.trim() !== '' && value !== 'RESTORE' ? 'Type RESTORE in capital letters.' : null) });
  const progress = h('div', { 'aria-live': 'polite' });
  const form = createForm({
    fields: { confirmation: confirm }, title: 'Restore',
    // The message already says whether the previous records are in use. Nothing may be added to it: in the worst case they are not.
    onRefused: (error) => {
      go('confirm');
      form.showBanner(banner({ tone: 'danger', title: 'The restore did not finish.', text: messageOf(error), children: [h('details', null, h('summary', null, 'Show details'), h('pre', null, detailsOf(error)))] }));
      return true;
    },
    submit: async () => {
      busy = true;
      go('result');
      progress.replaceChildren(banner({ tone: 'info', text: 'Restoring... Do not close the app.' }));
      try { return await api.backup.restore({ token, confirmation: 'RESTORE' }); } finally { busy = false; }
    },
    onSaved: (result) => progress.replaceChildren(banner({ tone: 'success', title: 'Restored.', text: `${result?.message ?? ''} The safety copy of the previous records is in the backups list (Before restore).` }),
      h('div', { class: 'restore-actions' }, button({ label: 'Open Dashboard', variant: 'primary', onClick: () => { dialog.close(); window.location.hash = '#/dashboard'; } }))),
  });
  const restoreButton = button({ label: 'Restore this backup', variant: 'danger', type: 'submit' });
  form.setButton(restoreButton);
  restoreButton.addEventListener('click', (event) => { event.preventDefault(); form.submit(); });
  panes.confirm.append(form.slot,
    banner({ tone: 'warning', title: 'This replaces everything.', text: 'Restoring replaces ALL current bookings, payments, stock, expenses and settings with the records in the backup. Anything recorded after that backup was made will be lost from the program. Staff names and passwords also go back to that date, so sign in with the password that was in use then. Check your paper invoices and receipts first.' }),
    banner({ tone: 'info', text: 'A safety copy of the records now here is made first, so this can be undone. It appears in the list as Before restore.' }),
    confirm.el, h('div', { class: 'restore-actions' }, h('span', { class: 'spacer' }), closeConfirm, restoreButton));
  panes.result.append(progress);
  confirm.input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); form.submit(); } });
  form.bindKeys(dialog.element);

  go('choose');
  listBackups();
  if (chosen) { token = chosen.token; inspection = chosen.inspection ?? null; check(); }
  return dialog;
}
