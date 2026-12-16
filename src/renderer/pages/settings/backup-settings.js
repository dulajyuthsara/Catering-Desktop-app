/**
 * Backup settings (SCREENS 23, Q28, PC-16, PC-17). The folder is chosen in a Windows window by the main process, which
 * also checks it can be written to. S-08: the program knows a copy reached the folder, not what happens to it afterwards.
 * Google Drive is different: Google itself confirms the copy (google-drive.js).
 */
import { formatTime } from '/shared/dates.js';
import { button, setBusy } from '../../components/buttons.js';
import { confirmDialog } from '../../components/dialog.js';
import { quantityField, selectField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { buildGoogleDrive } from './google-drive.js';
import { sectionForm, settingRow } from './shared.js';

const TIMES = ['06:00', '12:00', '15:00', '17:00', '18:00', '20:00', '22:00'];
const number = (name, label, value, min, max, unit, hint) => quantityField({ name, label, value, min, max, unit, hint, maxMessage: `Enter ${max} or fewer.`, required: `${label} is missing.` });

export async function buildBackupSettings(ctx, data, { reload, notices }) {
  const { backup } = data;
  const times = TIMES.includes(backup.dailyTime) ? TIMES : [...TIMES, backup.dailyTime].sort();
  const fields = {
    dailyTime: selectField({ name: 'dailyTime', label: 'Daily backup at', value: backup.dailyTime, options: times.map((time) => ({ value: time, label: formatTime(time) })) }),
    quietMinutes: number('quietMinutes', 'Wait after a change', backup.quietMinutes, 1, 60, 'minutes', 'A backup is made this long after the last change.'),
    maxDelayMinutes: number('maxDelayMinutes', 'But never wait longer than', backup.maxDelayMinutes, 5, 240, 'minutes'),
    keepRecent: number('keepRecent', 'Keep the newest', backup.keepRecent, 3, 100, 'backups'),
    keepDaily: number('keepDaily', 'Keep one a day for', backup.keepDaily, 3, 365, 'days'),
    keepWeekly: number('keepWeekly', 'Keep one a week for', backup.keepWeekly, 0, 104, 'weeks'),
    keepMonthly: number('keepMonthly', 'Keep one a month for', backup.keepMonthly, 0, 120, 'months'),
  };

  const choose = button({ label: backup.syncedFolder ? 'Change folder' : 'Choose folder', onClick: async () => {
    notices.clear(); setBusy(choose, true, 'Choosing...');
    try { if (await api.backup.chooseSyncedFolder()) { toast('Backup folder saved.'); await reload(); } } catch (error) { notices.refused(error, 'The folder was not changed.'); } finally { setBusy(choose, false); }
  } });
  const stop = backup.syncedFolder ? button({ label: 'Stop copying', variant: 'quiet', onClick: async () => {
    const sure = await confirmDialog({ title: 'Stop copying backups to this folder?', text: 'Backups stay on this computer only. Copies already in the folder are not removed.', confirmLabel: 'Stop copying' });
    if (!sure) return;
    try { await api.backup.clearSyncedFolder(); toast('Backups are no longer copied to a folder.'); await reload(); } catch (error) { notices.refused(error, 'The folder was not changed.'); }
  } }) : null;

  const drive = await buildGoogleDrive(ctx, { notices });

  return sectionForm(ctx, {
    title: 'Backup', fields,
    layout: h('div', { class: 'stack' },
      drive,
      settingRow('Backup folder', backup.syncedFolder || 'Not set', choose, stop),
      h('p', { class: 'form-note' }, 'One more copy, for example on a USB drive or in a folder that your OneDrive app watches. The program checks the copy in the folder. It cannot see what another app does with it afterwards.'),
      h('div', { class: 'form-grid' }, fields.dailyTime.el, h('span'), fields.quietMinutes.el, fields.maxDelayMinutes.el,
        fields.keepRecent.el, fields.keepDaily.el, fields.keepWeekly.el, fields.keepMonthly.el),
      h('p', null, h('a', { href: '#/backup' }, 'Open Backup & restore to back up now'))),
    submit: (values) => api.settings.updateBackup(values),
    onSaved: reload,
  });
}
