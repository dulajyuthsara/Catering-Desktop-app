import { createHash } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { writeJsonAtomically } from '../backup/files.js';
import { selectExpired } from '../backup/retention.js';
import { isOlderThanDay, minutesSince } from '../backup/schedule.js';
import { AppError } from '../domain/errors.js';
import { createGoogle, DriveError } from './google.js';
import { askPermission } from './sign-in.js';

const RETRY_MINUTES = 15;
const SIGN_IN_MS = 5 * 60_000;
/** The program is closing. A copy that does not finish in this time is made after the next start. */
const CLOSING_MS = 15_000;

const PROBLEMS = {
  OFFLINE: 'Google Drive could not be reached, so the backup was not saved there. Check the internet connection.',
  RECONNECT: 'Google Drive is no longer connected, so the backup was not saved there. Connect it again in Settings.',
  DRIVE_FULL: 'The Google Drive is full, so the backup was not saved there. Free some space in Google Drive, Gmail or Google Photos.',
  DRIVE_BUSY: 'Google Drive had a problem, so the backup was not saved there.',
  DRIVE_REFUSED: 'Google Drive did not accept the backup. Contact TriVista Labs if this message comes back.',
  COPY_MISMATCH: 'The copy in Google Drive did not match the backup, so it does not count.',
  BACKUP_FAILED: 'The backup could not be saved in Google Drive. Contact TriVista Labs if this message comes back.',
};
const codeOf = (error) => (error.code in PROBLEMS ? error.code : 'BACKUP_FAILED');

const stateFile = z.object({
  email: z.string(),
  key: z.string(),
  lastSuccess: z.object({ name: z.string(), sha256: z.string(), sizeBytes: z.number(), finishedAt: z.string() }).nullable(),
  problem: z.object({ code: z.enum(Object.keys(PROBLEMS)), since: z.string() }).nullable(),
});

/** Gmail ignores capitals, dots and anything after a plus sign. Other Google accounts do not ignore dots. */
export function sameAccount(one, other) {
  const plain = (email) => {
    const [name, domain] = email.trim().toLowerCase().split('@');
    return ['gmail.com', 'googlemail.com'].includes(domain) ? `${name.split('+')[0].replaceAll('.', '')}@gmail.com` : `${name}@${domain}`;
  };
  return plain(one) === plain(other);
}

const hash = (kind, bytes) => createHash(kind).update(bytes).digest('hex');
/** What Google worked out from the bytes it stored. Without any checksum the copy is not trusted. */
const isSame = (found, bytes, sha256) => (found.sha256Checksum ? found.sha256Checksum === sha256 : found.md5Checksum === hash('md5', bytes));

/**
 * Copies finished backups into the client's own Google Drive (Q28, PC-16, ADR 0012). The connection
 * belongs to this computer, so it is kept beside the records and not inside them: a backup never
 * holds the key to the Drive, and a restore does not change the connection.
 *
 * @param {() => ({id: string, secret: string}|null)} client names this program to Google
 * @param {{available: () => boolean, hide: (text: string) => string, show: (text: string) => string}} vault
 */
export function createDriveBackup({
  file, client, fetch, openBrowser, vault, clock, logger, onChanged = () => {}, signInMs = SIGN_IN_MS, closingMs = CLOSING_MS,
}) {
  let state = load();
  /** For about an hour. Never written down. */
  let access = null;
  let signingIn = null;
  let triedAt = null;
  let closing = new AbortController();
  let closingTimer = null;

  function load() {
    try {
      return stateFile.parse(JSON.parse(readFileSync(file, 'utf8')));
    } catch (error) {
      if (error.code !== 'ENOENT') logger.warn('The Google Drive connection could not be read', { code: error.code ?? error.name });
      return null;
    }
  }

  function save(next) {
    state = next;
    if (next) writeJsonAtomically(file, next);
    else rmSync(file, { force: true });
  }

  const google = () => {
    const found = client();
    if (!found) throw new AppError('DRIVE_NOT_PREPARED', 'This copy of the program is not prepared for Google Drive. Contact TriVista Labs.');
    return createGoogle({ fetch, client: found });
  };

  function keyOf({ key }) {
    try {
      return vault.show(key);
    } catch {
      throw new DriveError('RECONNECT', 'key of another Windows account');
    }
  }

  async function accessKey(service, connection, signal) {
    if (access?.for !== connection.key || access.until <= clock().getTime()) {
      const { accessKey: key, expiresIn } = await service.refresh(keyOf(connection), signal);
      access = { for: connection.key, key, until: clock().getTime() + (expiresIn - 60) * 1000 };
    }
    return access.key;
  }

  async function copy({ source, name, sha256, rules }, connection, signal) {
    const service = google();
    const bytes = await readFile(source);
    if (hash('sha256', bytes) !== sha256) throw new DriveError('BACKUP_FAILED', 'the local file changed');
    const key = await accessKey(service, connection, signal);
    const folderId = await service.findFolder(key, signal) ?? await service.createFolder(key, signal);
    const files = await service.list(key, folderId, signal);
    // It may be there already, if the connection ended after the last byte and before the answer.
    if (!files.some((found) => found.name === name && isSame(found, bytes, sha256))) {
      const made = await service.upload(key, { folderId, name, bytes, signal });
      if (!isSame(made, bytes, sha256)) {
        await service.moveToBin(key, made.id, signal).catch(() => {});
        throw new DriveError('COPY_MISMATCH');
      }
    }
    await removeExpired(service, { key, files, name, rules, signal });
    return bytes.length;
  }

  /** PC-17, with the same rule as the folders, and only after the new copy was checked (BK-07). */
  async function removeExpired(service, { key, files, name, rules, signal }) {
    try {
      const expired = new Set(selectExpired([...new Set([name, ...files.map((found) => found.name)])], { ...rules, now: clock(), justMade: name }));
      for (const old of files.filter((found) => expired.has(found.name))) await service.moveToBin(key, old.id, signal);
    } catch (error) {
      logger.warn('Expired backups in Google Drive were not removed', { code: error.code });
    }
  }

  const drive = {
    /** For the window. The key stays here. */
    status: () => ({
      available: client() !== null,
      connecting: signingIn !== null,
      connected: state !== null,
      email: state?.email ?? '',
      lastSuccess: state?.lastSuccess ? { name: state.lastSuccess.name, sizeBytes: state.lastSuccess.sizeBytes, finishedAt: state.lastSuccess.finishedAt } : null,
      problem: state?.problem ? { code: state.problem.code, message: PROBLEMS[state.problem.code], since: state.problem.since } : null,
    }),

    /** Returns the connected address, or null when staff cancelled. */
    async connect({ email }) {
      if (state) throw new AppError('INVALID_STATE', 'Google Drive is already connected. Disconnect it first to use another account.');
      if (signingIn) throw new AppError('INVALID_STATE', 'Google is already open in the browser. Finish the steps there, or press Cancel.');
      const service = google();
      if (!vault.available()) {
        throw new AppError('DRIVE_NO_VAULT', 'Windows cannot keep the connection safe on this computer, so nothing was connected. Contact TriVista Labs.');
      }
      const attempt = new AbortController();
      signingIn = attempt;
      onChanged();
      const { signal } = attempt;
      let refreshKey = null;
      try {
        const answer = await askPermission({ addressFor: (parts) => service.signInAddress({ email, ...parts }), openBrowser, signal, limitMs: signInMs });
        const keys = await service.exchange({ ...answer, signal });
        refreshKey = keys.refreshKey;
        const account = await service.account(keys.accessKey, signal);
        if (!sameAccount(account, email)) {
          throw new AppError('DRIVE_OTHER_ACCOUNT', `You signed in to Google as ${account}, but typed ${email}. Nothing was connected. Correct the address, or sign in with the right account.`,
            { fields: { email: 'Not the account that signed in' } });
        }
        signal.throwIfAborted();
        save({ email: account, key: vault.hide(refreshKey), lastSuccess: null, problem: null });
        triedAt = null;
        logger.info('Google Drive was connected');
        return account;
      } catch (error) {
        if (refreshKey) await service.revoke(refreshKey).catch(() => {}); // nothing may stay allowed that is not used
        if (signal.aborted) return null;
        if (error instanceof AppError) throw error;
        logger.error('Google Drive was not connected', { code: error.code, reason: error.reason, stack: error.stack });
        throw new AppError('DRIVE_NOT_CONNECTED', error.code === 'OFFLINE'
          ? 'Google could not be reached, so nothing was connected. Check the internet connection and try again.'
          : 'Google Drive could not be connected. Try again, and contact TriVista Labs if this message comes back.');
      } finally {
        signingIn = null;
        onChanged();
      }
    },

    cancel: () => signingIn?.abort(),

    /** Also ends the permission at Google, if the internet is there. Copies in the Drive stay. */
    async disconnect() {
      const connection = state;
      if (!connection) return;
      save(null);
      access = null;
      onChanged();
      try {
        await google().revoke(keyOf(connection));
      } catch (error) {
        logger.warn('The permission at Google was not ended', { code: error.code, reason: error.reason });
      }
    },

    /** True when the newest backup is not in the Drive yet and it is time to try. */
    isDue: (sha256, now) => state !== null && state.lastSuccess?.sha256 !== sha256 && state.problem?.code !== 'RECONNECT'
      && (triedAt === null || minutesSince(triedAt, now) >= RETRY_MINUTES),

    /** Never throws. Says "saved" only after Google returned the checksum of the same bytes (S-08). */
    async send(backup) {
      const connection = state;
      let sizeBytes = null;
      let problem = null;
      try {
        sizeBytes = await copy(backup, connection, closing.signal);
      } catch (error) {
        access = null;
        problem = codeOf(error);
        logger.error('A backup was not saved in Google Drive', { code: problem, cause: error.code, reason: error.reason, stack: error.stack });
      }
      const finishedAt = clock().toISOString();
      triedAt = finishedAt;
      // Disconnected or connected again in the meantime: then this result belongs to nothing.
      if (state?.key === connection.key) {
        try {
          save({ ...state, ...(problem ? { problem: { code: problem, since: state.problem?.since ?? finishedAt } } : { lastSuccess: { name: backup.name, sha256: backup.sha256, sizeBytes, finishedAt }, problem: null }) });
        } catch (error) {
          logger.error('The Google Drive result was not noted', { code: error.code });
        }
      }
      return {
        destination: 'google_drive', ok: problem === null, name: backup.name, sizeBytes, code: problem ?? '',
        message: problem ? PROBLEMS[problem] : `Saved in the Google Drive of ${connection.email} and checked.`,
      };
    },

    /** An office without internet for an hour is normal, so being offline is a warning only after a day. */
    attention(now) {
      if (!state?.problem) return null;
      const { code, since } = state.problem;
      if (code === 'OFFLINE' && !isOlderThanDay(state.lastSuccess?.finishedAt ?? since, now)) return null;
      const next = code === 'RECONNECT' ? '' : ' The program tries again by itself.';
      return { level: 'warning', code: `GOOGLE_${code}`, message: `${PROBLEMS[code]} The backup on this computer is safe.${next}` };
    },

    start() {
      clearTimeout(closingTimer);
      closing = new AbortController();
    },

    stop() {
      drive.cancel();
      clearTimeout(closingTimer);
      closingTimer = setTimeout(() => closing.abort(), closingMs);
      closingTimer.unref?.();
    },
  };
  return drive;
}
