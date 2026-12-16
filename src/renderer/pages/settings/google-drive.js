/**
 * Google Drive in the backup settings (Q28, PC-16, ADR 0012). The address only says which account is meant: the person
 * signs in and gives permission in the browser, at Google. It works on its own, apart from the form around it.
 */
import { banner } from '../../components/banner.js';
import { button, setBusy } from '../../components/buttons.js';
import { confirmDialog } from '../../components/dialog.js';
import { textField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { when } from '../backup/shared.js';
import { settingRow } from './shared.js';

const PRIVACY = 'Google asks for permission in your browser. The program can only use the backup files it puts there. It cannot see anything else in the Drive, and it never sees the password.';

export async function buildGoogleDrive(ctx, { notices }) {
  const el = h('div', { class: 'stack stack--tight drive-setting' });
  const email = textField({ name: 'driveEmail', label: 'Gmail address', placeholder: 'name@gmail.com', inputMode: 'email', maxLength: 254, required: 'Enter the Gmail address.' });
  let painted = '';

  const connect = button({ label: 'Connect Google Drive', variant: 'primary', onClick: start });
  email.input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault(); // Enter would save the form around it
    start();
  });
  const cancel = button({ label: 'Cancel', onClick: () => api.backup.cancelDrive() });
  const test = button({ label: 'Back up now', onClick: () => backUp() });
  const disconnect = button({ label: 'Disconnect', variant: 'quiet', onClick: stop });

  async function start() {
    notices.clear();
    if (email.validate()) return;
    try {
      const result = await api.backup.connectDrive({ email: email.get() });
      if (result) tell(result, 'Google Drive is connected.');
    } catch (error) {
      if (!error.isValidation) notices.refused(error, 'Google Drive was not connected.');
      else email.focus();
      if (error.fields.email) email.setError(error.fields.email); // last, because moving the focus checks the field again
    }
    await refresh();
  }

  async function backUp() {
    notices.clear();
    setBusy(test, true, 'Backing up...');
    try { tell(await api.backup.run(), 'Backup made.'); } catch (error) { notices.refused(error, 'The backup could not be started.'); } finally { setBusy(test, false); }
    await refresh();
  }

  /** Connected is not yet backed up, so the result of the first copy is said as well. */
  function tell(result, title) {
    const copy = result.destinations.find((entry) => entry.destination === 'google_drive');
    if (copy?.ok) toast(`${title} ${copy.message}`);
    else notices.show('warning', title, copy?.message ?? result.message);
  }

  async function stop() {
    const sure = await confirmDialog({ title: 'Disconnect Google Drive?', text: 'New backups are no longer saved there. Backups already in the Drive are not removed.', confirmLabel: 'Disconnect' });
    if (!sure) return;
    notices.clear();
    try { await api.backup.disconnectDrive(); toast('Google Drive is disconnected.'); } catch (error) { notices.refused(error, 'Google Drive was not disconnected.'); }
    await refresh();
  }

  function paint(drive) {
    const now = JSON.stringify(drive);
    if (now === painted) return; // what is being typed stays
    painted = now;
    if (drive.connected) {
      el.replaceChildren(
        settingRow('Google Drive', `Connected: ${drive.email}`, test, disconnect),
        ...(drive.problem ? [banner({ tone: 'warning', text: drive.problem.message })] : []),
        h('p', { class: 'form-note' }, drive.lastSuccess
          ? `Last copy in the Drive: ${when(drive.lastSuccess.finishedAt)}, checked. Every new backup is saved there in the folder "Lakshitha Catering backups".`
          : 'No backup has been saved in the Drive yet.'),
      );
    } else if (drive.connecting) {
      el.replaceChildren(settingRow('Google Drive', 'Waiting for Google', cancel),
        h('p', { class: 'form-note', role: 'status' }, 'Google is open in your browser. Sign in with the same address and allow the backup. Then come back here.'));
    } else if (!drive.available) {
      el.replaceChildren(settingRow('Google Drive', 'Not prepared'),
        h('p', { class: 'form-note' }, 'This copy of the program is not prepared for Google Drive. Contact TriVista Labs. Backups can still be copied to a folder.'));
    } else {
      el.replaceChildren(h('div', { class: 'drive-connect' }, email.el, connect), h('p', { class: 'form-note' }, PRIVACY));
    }
  }

  async function refresh() {
    try {
      const { drive } = await api.backup.status();
      if (drive && ctx.isCurrent()) paint(drive);
    } catch { /* the next change of the backups asks again */ }
  }

  ctx.on('backup-changed', refresh);
  await refresh();
  return el;
}
