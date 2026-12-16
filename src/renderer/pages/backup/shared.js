/**
 * Words and small helpers for the backup page. S-08: the program only knows that a copy reached a folder. It never says
 * "synced", "uploaded" or "in the cloud", because what the Drive or OneDrive app does afterwards is not visible here.
 * A connected Google Drive is the exception: Google returns the checksum of what it stored.
 */
import { formatTimestamp } from '../../lib/format.js';
import { h } from '../../lib/dom.js';

export const KIND = {
  manual: 'Manual', change: 'After changes', daily: 'Daily', startup: 'When the program started', shutdown: 'When the program closed',
  pre_migration: 'Before upgrade', pre_restore: 'Before restore',
};

/** Where one result went, in staff words. */
export const PLACE = { local: 'This computer', synced_folder: 'Backup folder', chosen_folder: 'The folder you chose', google_drive: 'Google Drive' };

export const S08_NOTE = 'If your OneDrive or Google Drive app watches that folder, it copies the files to the internet when it is connected. This program cannot see whether that has finished.';

/** "3 hours ago", for a person deciding whether the last backup is recent enough. Display only. */
export function ago(timestamp) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(timestamp)) / 60_000));
  if (Number.isNaN(minutes)) return '';
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export const when = (timestamp) => (timestamp ? formatTimestamp(timestamp) : '');

export const size = (bytes) => (bytes === null || bytes === undefined ? '' : bytes < 1_048_576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`);

/** What each place did with one backup, as a list. A failed place says why, in the words the main process wrote. */
export function resultList(destinations) {
  return h('ul', { class: 'result-list' }, destinations.map((entry) => h('li', null,
    h('strong', null, `${PLACE[entry.destination] ?? entry.destination}: `), entry.ok ? '' : 'Not saved. ', entry.message)));
}
