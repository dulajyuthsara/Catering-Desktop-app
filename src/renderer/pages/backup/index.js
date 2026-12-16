/**
 * Backup and restore (SCREENS 22, Q28-Q30, S-07, S-08). Says truthfully what was made, checked and copied, and where each
 * copy went. `ok` is always checked: a backup that failed its check is never reported as made.
 */
import { banner } from '../../components/banner.js';
import { button, setBusy } from '../../components/buttons.js';
import { noticeSlot } from '../../components/notices.js';
import { definitionList, panel } from '../../components/panel.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { dataTable } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf } from '../../lib/api.js';
import { h, icon } from '../../lib/dom.js';
import { formatTime, pluralize } from '../../lib/format.js';
import { openRestoreFlow } from './restore.js';
import { ago, KIND, resultList, S08_NOTE, size, when } from './shared.js';

/** One row for each backup name: the files may exist in two places, and the log says what happened to each copy. */
function groupBackups(files, history) {
  const rows = new Map();
  for (const file of files) {
    const row = rows.get(file.name) ?? { name: file.name, createdAt: file.createdAt, trigger: file.trigger, sizeBytes: file.sizeBytes, places: [], token: null };
    row.places.push(file.location);
    if (file.location === 'local') row.token = file.token;
    rows.set(file.name, row);
  }
  for (const row of rows.values()) {
    const attempts = history.filter((entry) => entry.backupName === row.name && entry.destination === 'synced_folder');
    row.copy = attempts[0] ?? null;
    row.checked = history.some((entry) => entry.backupName === row.name && entry.destination === 'local' && entry.status === 'success');
  }
  return [...rows.values()].filter((row) => row.token !== null);
}

export async function mountBackup(ctx) {
  const notices = noticeSlot();
  const statusHost = h('div', { class: 'stack', 'aria-live': 'polite' });
  const run = button({ label: 'Back up now', icon: 'hard-drive', variant: 'primary', onClick: () => makeBackup(() => api.backup.run(), run, 'Backing up...') });
  const copy = button({ label: 'Copy to another folder or USB drive', icon: 'folder-open', onClick: () => makeBackup(() => api.backup.copyToFolder(), copy, 'Copying...') });
  ctx.setHeader({ title: 'Backup & restore', actions: [button({ label: 'Restore from a backup', icon: 'undo-2', variant: 'quiet', onClick: () => openRestoreFlow() }), copy, run] });

  const table = dataTable({
    label: 'Backups', density: 'two-line', rowMenuLabel: (row) => `Actions for the backup of ${when(row.createdAt)}`,
    rowMenu: (row) => [
      { label: 'Check this backup', icon: 'shield-check', onSelect: () => checkOne(row) },
      { label: 'Restore this backup', icon: 'undo-2', danger: true, onSelect: () => openRestoreFlow({ chosen: { token: row.token } }) },
      { label: 'Show in folder', icon: 'folder-open', onSelect: () => api.app.openBackupFolder().catch((error) => notices.refused(error, 'Could not open the folder.')) },
    ],
    columns: [
      { key: 'when', label: 'Date and time', primary: true, width: '190px', cell: (row) => when(row.createdAt) },
      { key: 'kind', label: 'Kind', width: '170px', cell: (row) => KIND[row.trigger] ?? row.trigger },
      { key: 'size', label: 'Size', num: true, width: '90px', cell: (row) => size(row.sizeBytes) },
      { key: 'checked', label: 'Checked', width: '160px', cell: (row) => (row.checked ? 'Checked' : 'No record of a check') },
      { key: 'copied', label: 'Copied to the backup folder', cell: (row) => copiedText(row) },
    ],
  });
  let hasFolder = false;
  const copiedText = (row) => {
    if (!hasFolder) return h('span', { class: 'is-muted' }, 'No folder chosen');
    if (!row.copy) return h('span', { class: 'is-muted' }, 'Not recorded');
    return row.copy.status === 'success' ? `Copied at ${when(row.copy.finishedAt)}` : h('span', { class: 'truncate', title: row.copy.message }, `Not copied: ${row.copy.message}`);
  };

  const driveText = ({ email, lastSuccess }) => (lastSuccess
    ? `Saved in the Google Drive of ${email} at ${when(lastSuccess.finishedAt)} and checked.` : `Nothing has been saved in the Google Drive of ${email} yet.`);

  function paintStatus(status) {
    hasFolder = status.synced !== null;
    const last = status.local.lastSuccess;
    const copiedAt = status.synced?.lastSuccess;
    const problem = status.attention;
    const lines = [
      last ? h('p', { class: 'status-sentence' }, `Last good backup: ${when(last.finishedAt)} (${ago(last.finishedAt)}). It was saved on this computer and checked.`)
        : h('p', { class: 'status-sentence' }, 'There is no good backup yet.'),
      status.synced
        ? h('p', null, copiedAt ? `Copied to the folder ${status.synced.folder} at ${when(copiedAt.finishedAt)}.` : `Nothing has been copied to the folder ${status.synced.folder} yet.`)
        : status.drive?.connected ? null : h('p', null, 'No second place is chosen. Backups are only on this computer.'),
      status.drive?.connected ? h('p', null, driveText(status.drive)) : null,
      ...(status.synced ? [h('p', { class: 'is-muted' }, S08_NOTE)] : []),
    ].filter(Boolean);
    statusHost.replaceChildren(
      ...(problem ? [banner({ tone: problem.level === 'danger' ? 'danger' : 'warning', text: problem.message, action: status.synced && !problem.code.startsWith('GOOGLE_') ? undefined : { label: 'Open backup settings', onClick: () => ctx.navigate('/settings?tab=backup') } })] : []),
      ...(status.running ? [banner({ tone: 'info', text: 'A backup is being made now.' })] : []),
      panel({
        body: h('div', { class: 'status-panel' }, h('span', { class: 'status-panel__icon' }, icon(problem?.level === 'danger' ? 'circle-alert' : 'shield-check', { size: 28 })), h('div', { class: 'stack stack--tight' }, ...lines)),
      }),
      definitionList([
        ['Daily backup', `At ${formatTime(status.dailyTime)}, if anything changed since the last backup`],
        ['Google Drive', status.drive?.connected ? status.drive.email : null],
        ['Backup folder', status.synced?.folder ?? null],
      ]),
      h('p', null, h('a', { href: '#/settings?tab=backup' }, 'Change backup settings')));
  }

  async function load() {
    try {
      const [status, files, history] = await Promise.all([api.backup.status(), api.backup.available(), api.backup.history({ page: 1, pageSize: 100 })]);
      if (!ctx.isCurrent()) return;
      paintStatus(status);
      const rows = groupBackups(files, history.rows);
      if (rows.length === 0) {
        table.setEmpty(emptyState({ icon: 'hard-drive', title: 'No backups yet', text: 'Press Back up now to make the first one.', action: { label: 'Back up now', icon: 'hard-drive', onClick: () => run.click() } }));
      } else { table.setRows(rows, { footer: { label: pluralize(rows.length, 'backup'), cells: {} } }); }
    } catch (error) {
      if (!ctx.isCurrent()) return;
      statusHost.replaceChildren();
      table.setError(errorState({ title: 'Could not load the backups', details: detailsOf(error), onRetry: load }));
    }
  }

  /** Both buttons end the same way: say what each place did. A closed Windows window (null) is not a problem. */
  async function makeBackup(start, trigger, busyLabel) {
    notices.clear();
    setBusy(trigger, true, busyLabel);
    try {
      const result = await start();
      if (result === null) return;
      const everyPlace = result.destinations.every((entry) => entry.ok);
      const tone = !result.ok ? 'danger' : everyPlace ? 'success' : 'warning';
      const title = !result.ok ? 'The backup was not made.' : everyPlace ? 'Backup made and checked.' : 'Backup made, but not copied everywhere.';
      const element = banner({ tone, title, text: result.ok ? undefined : `${result.message} Your records are safe on this computer.`, children: [resultList(result.destinations)], dismissible: true });
      notices.el.replaceChildren(element);
      if (result.ok && everyPlace) toast('Backup made and checked.');
    } catch (error) { notices.refused(error, 'The backup could not be started.'); } finally { setBusy(trigger, false); }
    await load();
  }

  async function checkOne(row) {
    notices.clear();
    try {
      const found = await api.backup.inspect({ token: row.token });
      if (found.restorable) toast(`Backup of ${when(row.createdAt)} is readable and passed its check.`);
      else notices.show('danger', 'This backup failed its check.', `${found.reason ?? 'It cannot be used.'} It is kept. Make a new backup.`);
    } catch (error) { notices.refused(error, 'Could not check the backup.'); }
  }

  ctx.main.replaceChildren(h('div', { class: 'stack backup-page' }, notices.el, statusHost, table.el));
  statusHost.replaceChildren(skeleton({ rows: 2, label: 'Loading the backup status' }));
  table.setLoading();
  ctx.on('backup-changed', load);
  await load();
}

export const routes = [{ path: '/backup', title: 'Backup & restore', mount: mountBackup }];
