import { existsSync } from 'node:fs';
import { open, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import { z } from 'zod';
import { toBusinessDate } from '../../shared/dates.js';
import { openReadOnly } from '../database/connection.js';
import { checkStructure } from '../database/integrity.js';
import { appliedMigrations, loadMigrations, planMigrations } from '../database/migrator.js';
import { AppError } from '../domain/errors.js';
import { describeRecords, hasExpectedObjects, readFigures } from './checks.js';
import { hashFile, requireSpace, writeAll } from './files.js';
import { MAX_SEQUENCE } from './marker.js';
import { fileStamp, TRIGGERS } from './names.js';
import { damagedBackup, isDamage, newerBackup, notABackup, unreadableBackup } from './problems.js';
import { openZip, writeZip } from './zip.js';

const DATABASE = 'business.db';
const MANIFEST = 'manifest.json';
const FORMAT = 'lakshitha-catering-backup';
const FORMAT_VERSION = 1;
/** Far beyond this business, and well below the size where ZIP needs its 64-bit form. */
const MAX_DATABASE_BYTES = 2 * 1024 ** 3;
const LIMITS = { [DATABASE]: MAX_DATABASE_BYTES, [MANIFEST]: 64 * 1024 };

const figures = z.object({ counts: z.record(z.string(), z.int()) }).catchall(z.int());

const manifestSchema = z.object({
  format: z.literal(FORMAT),
  formatVersion: z.literal(FORMAT_VERSION),
  appVersion: z.string().max(60),
  schemaVersion: z.int().positive(),
  createdAt: z.iso.datetime(),
  businessDate: z.iso.date(),
  trigger: z.enum(TRIGGERS),
  database: z.object({ name: z.literal(DATABASE), sizeBytes: z.int().positive(), sha256: z.string().regex(/^[0-9a-f]{64}$/) }),
  figures: figures.nullable(),
  invoiceSequence: z.int().min(0).max(MAX_SEQUENCE),
  warnings: z.array(z.string().max(200)).max(50),
});

function parseManifest(bytes) {
  let content;
  try {
    content = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw damagedBackup('the manifest cannot be read');
  }
  if (content?.format !== FORMAT) throw notABackup('another format');
  if (Number.isInteger(content.formatVersion) && content.formatVersion > FORMAT_VERSION) {
    throw newerBackup({ formatVersion: content.formatVersion });
  }
  const parsed = manifestSchema.safeParse(content);
  if (!parsed.success) throw damagedBackup(`manifest: ${parsed.error.issues[0].path.join('.')}`);
  return parsed.data;
}

/**
 * A snapshot of the live database is marked for WAL mode and would create companion files
 * whenever it is opened. In the plain mode it is one complete file, also for other tools.
 */
function makeSingleFile(snapshot) {
  const db = new Database(snapshot, { fileMustExist: true });
  try {
    const mode = db.pragma('journal_mode = DELETE', { simple: true });
    if (mode !== 'delete') throw new Error(`The snapshot stayed in ${mode} mode`);
  } finally {
    db.close();
  }
  if (existsSync(`${snapshot}-wal`)) throw new Error('The snapshot is not one complete file');
}

const checkFailed = (problems) => new AppError('BACKUP_CHECK_FAILED', 'The snapshot did not pass its check.', { problems });

/** Checks a snapshot, packs it with its manifest, and reads the result back (S-05). */
export async function packSnapshot({ snapshot, archive, appVersion, createdAt, trigger, migrations = loadMigrations() }) {
  let records;
  try {
    makeSingleFile(snapshot);
    const db = openReadOnly(snapshot);
    try {
      records = describeRecords(db, migrations);
    } finally {
      db.close();
    }
  } catch (error) {
    throw isDamage(error) ? checkFailed([error.message]) : error;
  }
  if (records.problems.length > 0) throw checkFailed(records.problems);
  if (records.schemaVersion === 0) throw checkFailed(['The file holds no records']);

  const instant = new Date(createdAt);
  const { size } = await stat(snapshot);
  if (size > MAX_DATABASE_BYTES) throw new Error('The records are too large for a backup file');
  const manifest = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    appVersion,
    schemaVersion: records.schemaVersion,
    createdAt,
    businessDate: toBusinessDate(instant),
    trigger,
    database: { name: DATABASE, sizeBytes: size, sha256: await hashFile(snapshot) },
    figures: records.figures,
    invoiceSequence: records.invoiceSequence,
    warnings: records.mismatches,
  };
  await writeZip(archive, [
    { name: DATABASE, file: snapshot },
    { name: MANIFEST, bytes: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`) },
  ], { stamp: fileStamp(instant) });
  await withArchive(archive, async (zip) => checkDatabaseEntry(zip, parseManifest(await zip.read(MANIFEST)), () => {}));
  return { manifest, sizeBytes: (await stat(archive)).size, sha256: await hashFile(archive) };
}

async function withArchive(file, work) {
  let zip;
  try {
    zip = await openZip(file, LIMITS);
    return await work(zip);
  } catch (error) {
    if (!(error instanceof AppError) && error.syscall && !error.writing) throw unreadableBackup(error);
    throw error;
  } finally {
    await zip?.close();
  }
}

async function checkDatabaseEntry(zip, manifest, onChunk) {
  const { size, sha256 } = await zip.stream(DATABASE, onChunk);
  if (size !== manifest.database.sizeBytes || sha256 !== manifest.database.sha256) {
    throw damagedBackup('the records do not match the manifest');
  }
}

/** Reads the small part only. Enough to know that a file is ours, not that it can be restored. */
export const readManifest = ({ file }) => withArchive(file, async (zip) => parseManifest(await zip.read(MANIFEST)));

/** Marks a failure of our own disk, so it is not reported as a problem with the chosen file. */
async function writing(work) {
  try {
    return await work;
  } catch (error) {
    throw Object.assign(error, { writing: true });
  }
}

async function extract(zip, manifest, target) {
  // SL-2: refused before a byte is written, so a false size cannot fill the disk first.
  if (zip.sizeOf(DATABASE) !== manifest.database.sizeBytes) throw damagedBackup('the size of the records does not match the manifest');
  await requireSpace(path.dirname(target), manifest.database.sizeBytes);
  const handle = await writing(open(target, 'wx'));
  try {
    let position = 0;
    await checkDatabaseEntry(zip, manifest, async (chunk) => {
      await writing(writeAll(handle, chunk, position));
      position += chunk.length;
    });
    await writing(handle.sync());
  } finally {
    await handle.close();
  }
}

/**
 * Unpacks a chosen backup into `target` and checks everything a restore depends on. The
 * chosen file is never changed. When a refusal is about the version, `details.manifest`
 * still says what the backup is.
 */
export async function openBackup({ file, target, migrations = loadMigrations() }) {
  const { size: sizeBytes } = await stat(file).catch((error) => { throw unreadableBackup(error); });
  const manifest = await withArchive(file, async (zip) => {
    const found = parseManifest(await zip.read(MANIFEST));
    await extract(zip, found, target);
    return found;
  });
  const details = { manifest, sizeBytes };
  try {
    const db = openReadOnly(target);
    try {
      return { ...details, records: checkExtracted(db, manifest, migrations) };
    } finally {
      db.close();
    }
  } catch (error) {
    if (error instanceof AppError) throw Object.assign(error, { details: { ...error.details, ...details } });
    if (String(error.code).startsWith('SQLITE_')) throw damagedBackup(error.code);
    throw error;
  } finally {
    for (const companion of ['-wal', '-shm']) await rm(`${target}${companion}`, { force: true });
  }
}

/** Versions 1, 2, 3 and so on without a gap, as many as the manifest says. */
function checkVersionList(db, manifest) {
  const versions = appliedMigrations(db).map(({ version }) => version);
  if (versions.length === 0 || versions.some((version, index) => version !== index + 1)) throw damagedBackup('the list of versions is not complete');
  if (versions.length !== manifest.schemaVersion) throw damagedBackup('the version does not match the manifest');
}

/** The structure is compared first, so no query of the program runs on a file made by something else (SM-1). */
function checkExtracted(db, manifest, migrations) {
  if (manifest.schemaVersion > migrations.at(-1).version) {
    // Refused either way. The list of versions only decides whether staff read "newer" or "damaged".
    checkVersionList(db, manifest);
    throw newerBackup({ databaseVersion: manifest.schemaVersion });
  }
  if (!hasExpectedObjects(db, migrations, manifest.schemaVersion)) throw damagedBackup('the tables are not the ones of this program');
  const problems = checkStructure(db);
  if (problems.length > 0) throw damagedBackup(problems.join(', '));
  checkVersionList(db, manifest);
  planMigrations(db, migrations); // the checksums of the versions must be ours too
  return readFigures(db, migrations);
}
