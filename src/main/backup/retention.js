import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { addDays, monthOf, weekdayOf } from '../../shared/dates.js';
import { readManifest } from './archive.js';
import { isPartialName, parseBackupName } from './names.js';

const DAY_MS = 86_400_000;
const SAFETY_DAYS = 30;
const PARTIAL_MS = 3_600_000;

const isSafetyCopy = ({ trigger }) => trigger === 'pre_restore' || trigger === 'pre_migration';
const ageInDays = ({ createdAt }, now) => (now.getTime() - Date.parse(createdAt)) / DAY_MS;
const mondayOf = (date) => addDays(date, -((weekdayOf(date) + 6) % 7));

/** The newest of each period, for the most recent periods that have a backup at all. */
function newestPerPeriod(backups, periodOf, count) {
  const periods = new Map();
  for (const backup of backups) {
    const period = periodOf(backup);
    if (!periods.has(period)) periods.set(period, backup);
  }
  return [...periods.values()].slice(0, count);
}

/**
 * PC-17. Chooses which backups are no longer needed. `justMade` was verified a moment ago
 * and always stays, also if the clock was set back and its name looks old. Files dated in
 * the future come from a wrong clock: they stay, and they do not use up a place.
 *
 * @param {string[]} names every file name in the folder. Foreign names are ignored (BK-08)
 */
export function selectExpired(names, { now, justMade, keepRecent, keepDaily, keepWeekly, keepMonthly }) {
  const backups = names.map(parseBackupName)
    .filter((backup) => backup !== null && ageInDays(backup, now) >= 0)
    .sort((a, b) => (a.createdAt === b.createdAt ? (a.name < b.name ? 1 : -1) : (a.createdAt < b.createdAt ? 1 : -1)));
  // A copy from before a restore holds records that were replaced, so it never stands for its day.
  const regular = backups.filter((backup) => !isSafetyCopy(backup));
  const keep = new Set([
    ...regular.slice(0, Math.max(keepRecent, 1)),
    ...newestPerPeriod(regular, (backup) => backup.businessDate, keepDaily),
    ...newestPerPeriod(regular, (backup) => mondayOf(backup.businessDate), keepWeekly),
    ...newestPerPeriod(regular, (backup) => monthOf(backup.businessDate), keepMonthly),
    ...backups.slice(0, 1),
    ...backups.filter((backup) => isSafetyCopy(backup) && ageInDays(backup, now) < SAFETY_DAYS),
  ].map((backup) => backup.name));
  return backups.map((backup) => backup.name).filter((name) => name !== justMade && !keep.has(name));
}

/**
 * Removes expired backups from one folder. Called only after a new backup in the same
 * folder was verified, so a failing backup never costs an old one (BK-07). A file is
 * removed only if its name and its content are ours. If it cannot be read, it stays.
 */
export async function prune({ folder, now, justMade, ...rules }) {
  const instant = new Date(now);
  const names = await readdir(folder);
  const removed = [];
  const left = [];
  for (const name of selectExpired(names, { now: instant, justMade, ...rules })) {
    const file = path.join(folder, name);
    try {
      await readManifest({ file });
      await rm(file);
      removed.push(name);
    } catch (error) {
      left.push({ name, code: error.code ?? 'UNKNOWN' });
    }
  }
  await removeLeftovers(folder, names, instant);
  return { removed, left };
}

/** Half-written files from a crash or a removed drive. A fresh one may belong to another computer. */
async function removeLeftovers(folder, names, now) {
  for (const name of names.filter(isPartialName)) {
    const file = path.join(folder, name);
    try {
      const { mtimeMs } = await stat(file);
      if (Math.abs(now.getTime() - mtimeMs) > PARTIAL_MS) await rm(file);
    } catch {
      // Tried again after the next backup.
    }
  }
}
