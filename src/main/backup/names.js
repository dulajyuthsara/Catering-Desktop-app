import { toBusinessDate } from '../../shared/dates.js';

/** Why a backup was made. The same list as the CHECK on `backup_logs.trigger_type`. */
export const TRIGGERS = Object.freeze([
  'manual', 'change', 'daily', 'startup', 'shutdown', 'pre_migration', 'pre_restore',
]);

const FILE = `lakshitha-backup-(\\d{8})-(\\d{6})-(${TRIGGERS.join('|')})(?:-([2-9]|[1-9]\\d{1,3}))?\\.zip`;
const BACKUP = new RegExp(`^${FILE}$`);
const PARTIAL = new RegExp(`^${FILE}\\.[0-9a-f]{12}\\.partial$`);

const clockTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** `20261208-143205`, as the office clock reads. */
export function fileStamp(instant) {
  return `${toBusinessDate(instant).replaceAll('-', '')}-${clockTime.format(instant).replaceAll(':', '')}`;
}

export const backupName = (instant, trigger) => `lakshitha-backup-${fileStamp(instant)}-${trigger}.zip`;

/** The second backup in the same second, or after the clock was set back, gets `-2`. */
export const numberedName = (name, number) => (number === 1 ? name : name.replace(/\.zip$/, `-${number}.zip`));

/** A file being written never has a name that could be taken for a finished backup (BK-05). */
export const partialName = (name, random) => `${name}.${random}.partial`;
export const isPartialName = (name) => PARTIAL.test(name);

/** What the name says, or null for a file that is not ours. Nothing is opened. */
export function parseBackupName(name) {
  const match = BACKUP.exec(name);
  if (!match) return null;
  const [, day, time, trigger] = match;
  const date = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`;
  // Sri Lanka is UTC+05:30 all year.
  const instant = new Date(`${date}T${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4)}+05:30`);
  if (Number.isNaN(instant.getTime()) || toBusinessDate(instant) !== date) return null;
  return { name, createdAt: instant.toISOString(), businessDate: date, trigger };
}
