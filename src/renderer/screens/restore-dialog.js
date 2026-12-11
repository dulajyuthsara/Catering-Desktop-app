/**
 * Choosing and restoring a backup, used by the recovery screen and by first-run setup (new computer).
 * Replacing records needs the word RESTORE typed, so a stray click cannot do it.
 * The page restarts by itself after a successful restore (the main process reloads it).
 */
import { banner, focusBanner } from '../components/banner.js';
import { button, setBusy } from '../components/buttons.js';
import { openDialog } from '../components/dialog.js';
import { textField } from '../components/fields.js';
import { ApiError, api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { count, formatTimestamp, money } from '../lib/format.js';
import { definitionList } from '../components/panel.js';
import { KIND, size } from '../pages/backup/shared.js';

const humanize = (key) => key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());

/** What a backup holds, in plain words. Only what the check reported: nothing is guessed. */
export function inspectionSummary(inspection) {
  const figures = inspection.figures && typeof inspection.figures === 'object'
    ? Object.entries(inspection.figures).filter(([, value]) => ['number', 'string'].includes(typeof value)).map(([key, value]) => (key.endsWith('Cents') && Number.isSafeInteger(value) ? [humanize(key.slice(0, -5)), money(value)] : [humanize(key), typeof value === 'number' ? count(value) : String(value)]))
    : [];
  return h('div', { class: 'stack' },
    inspection.restorable
      ? banner({ tone: 'success', text: 'This backup passed its check and can be restored.' })
      : banner({ tone: 'danger', title: 'This backup cannot be used.', text: inspection.reason ?? 'It did not pass its check. Choose another one.' }),
    ...(inspection.warnings?.length ? [banner({ tone: 'warning', text: 'Some totals in this backup do not agree with each other. It can still be restored.' })] : []),
    definitionList([
      ['File', inspection.name],
      ['Made on', inspection.createdAt ? formatTimestamp(inspection.createdAt) : null],
      ['Kind', KIND[inspection.trigger] ?? inspection.trigger],
      ['Size', size(inspection.sizeBytes)],
      ['Program version', inspection.appVersion],
      ...figures,
    ]));
}

/**
 * @param {{title: string, intro: string, list?: () => Promise<any[]>, chooseFile: () => Promise<any>,
 *   inspect?: (token: string) => Promise<any>, restore: (token: string) => Promise<any>}} options
 */
export function openRestoreDialog({ title, intro, list, chooseFile, inspect, restore }) {
  let token = null;
  let inspected = null;
  const status = h('div');
  const summary = h('div');
  const choices = h('div', { class: 'backup-choices', role: 'radiogroup', 'aria-label': 'Backups found', hidden: true });
  const confirm = textField({ name: 'confirmation', label: 'Type RESTORE to continue', hint: 'Restoring replaces the records now on this computer with the ones in the backup.' });
  const confirmBox = h('div', { hidden: true }, confirm.el);
  const restoreButton = button({ label: 'Restore this backup', variant: 'danger', onClick: () => doRestore() });
  const closeButton = button({ label: 'Close', onClick: () => dialog.close() });
  const chooseButton = button({ label: 'Choose a backup file...', icon: 'folder-open', onClick: () => pickFile() });

  const showError = (error) => {
    const element = banner({ tone: 'danger', text: error instanceof ApiError ? error.message : 'Something went wrong. Nothing was changed.' });
    status.replaceChildren(element);
    focusBanner(element);
  };

  function show(result) {
    token = result.token;
    inspected = result.inspection;
    summary.replaceChildren(inspectionSummary(inspected));
    confirmBox.hidden = !inspected.restorable;
    restoreButton.hidden = !inspected.restorable;
    status.replaceChildren();
    if (inspected.restorable) confirm.focus();
  }

  /** Only the newest choice may show its result, so the backup on screen is always the one that would be restored. */
  let latest = 0;
  async function check(chosen) {
    const mine = (latest += 1);
    token = null;
    summary.replaceChildren();
    confirmBox.hidden = true;
    restoreButton.hidden = true;
    setBusy(chooseButton, true, 'Checking...');
    try {
      const inspection = inspect ? await inspect(chosen.token) : chosen.inspection;
      if (mine === latest) show({ token: chosen.token, inspection });
    } catch (error) { if (mine === latest) showError(error); } finally { if (mine === latest) setBusy(chooseButton, false); }
  }

  async function pickFile() {
    try {
      const chosen = await chooseFile();
      if (chosen) await check(chosen);
    } catch (error) { showError(error); }
  }

  async function doRestore() {
    if (!token) return;
    if (confirm.get().trim() !== 'RESTORE') {
      confirm.setError('Type RESTORE in capital letters to continue.');
      confirm.focus();
      return;
    }
    confirm.setError(null);
    setBusy(restoreButton, true, 'Restoring...');
    status.replaceChildren(banner({ tone: 'info', text: 'Restoring. Do not close the program.' }));
    try {
      await restore(token);
      // The main process reloads the page by itself when the records are open again.
      status.replaceChildren(banner({ tone: 'success', text: 'Restored. The program is opening with the restored records.' }));
    } catch (error) {
      setBusy(restoreButton, false);
      showError(error);
    }
  }

  const dialog = openDialog({
    title, size: 'md', body: [h('p', { class: 'dialog__text' }, intro), choices, h('div', null, chooseButton), status, summary, confirmBox],
    footer: [closeButton, restoreButton], dirty: () => confirm.get() !== '',
  });
  restoreButton.hidden = true;

  if (list) {
    list().then((backups) => {
      if (backups.length === 0) { choices.replaceChildren(); return; }
      choices.hidden = false;
      choices.replaceChildren(...backups.map((backup) => h('label', null,
        h('input', { type: 'radio', name: 'backup', value: backup.token, checked: false, onChange: () => check(backup) }),
        h('span', null, `${backup.createdAt ? formatTimestamp(backup.createdAt) : backup.name} `, h('span', { class: 'is-muted' }, `${KIND[backup.trigger] ?? ''} ${size(backup.sizeBytes)}`.trim())),
        )));
    }).catch((error) => {
      showError(error);
    });
  }
  return dialog;
}

export const recoveryRestore = (options = {}) => openRestoreDialog({
  title: 'Restore from a backup',
  intro: 'Choose a backup. It is checked before anything is replaced, and you type RESTORE to go ahead. A safety copy of the records now here is kept. Staff names and passwords go back to the date of the backup.',
  list: () => api.recovery.backups(),
  chooseFile: () => api.recovery.chooseFile(),
  inspect: (token) => api.recovery.inspect({ token }),
  restore: (token) => api.recovery.restore({ token, confirmation: 'RESTORE' }),
  ...options,
});
