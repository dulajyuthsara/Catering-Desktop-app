import Database from 'better-sqlite3';
import { checkReconciliation, checkStructure, keyFigures } from '../database/integrity.js';
import { latestVersion, migrate, schemaVersion } from '../database/migrator.js';

/** The last number given out, also if its invoice is not in this file. */
export function invoiceSequence(db) {
  return db.prepare(`SELECT MAX(
      (SELECT IFNULL(MAX(last_value), 0) FROM number_sequences WHERE name = 'invoice'),
      (SELECT IFNULL(MAX(sequence), 0) FROM invoices)) AS highest`).get().highest;
}

/**
 * Everything a backup must know about a database of our own. `problems` means that the file is
 * broken. `mismatches` means that the file is sound but some totals do not agree: such a
 * backup is kept with a warning, because refusing it would leave staff with no backup at all.
 *
 * The figures are written for the newest schema. A file from another version still gets
 * the structure check, and figures that cannot be read there are null.
 */
export function describeRecords(db, migrations) {
  const problems = checkStructure(db);
  if (problems.length > 0) return { problems, mismatches: [], schemaVersion: 0, figures: null, invoiceSequence: 0 };
  return { problems, ...readFigures(db, migrations) };
}

/** Runs the program's own queries, so a chosen file must pass `hasExpectedObjects` before this. */
export function readFigures(db, migrations) {
  const version = schemaVersion(db);
  const attempt = (read, otherwise) => {
    try {
      return read(db);
    } catch (error) {
      if (version === latestVersion(migrations) || error.code !== 'SQLITE_ERROR') throw error;
      return otherwise;
    }
  };
  return {
    schemaVersion: version,
    mismatches: attempt(checkReconciliation, []),
    figures: attempt(keyFigures, null),
    invoiceSequence: attempt(invoiceSequence, 0),
  };
}

/**
 * Made by ANALYZE and `PRAGMA optimize`, never by a migration. Only these tables, with exactly the
 * engine's text, are left out: a trigger or view under one of these names is compared like anything else.
 */
const STATISTICS = new Map([
  ['sqlite_stat1', 'CREATE TABLE sqlite_stat1(tbl,idx,stat)'],
  ['sqlite_stat4', 'CREATE TABLE sqlite_stat4(tbl,idx,neq,nlt,ndlt,sample)'],
]);
const isStatistics = (row) => row.type === 'table' && row.tbl_name === row.name && STATISTICS.get(row.name) === row.sql;

/** Line endings are left out, because a Git checkout may change them in the migration files. */
const objectsIn = (db) => db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name').all()
  .filter((row) => !isStatistics(row))
  .map((row) => ({ ...row, sql: row.sql === null ? null : row.sql.replaceAll('\r', '') }));

/**
 * True if the file has exactly the tables, indexes, views and triggers of `version`, word
 * for word. A chosen file is untrusted: a trigger could change records long after the
 * restore, a view could answer our queries with anything, and a table without one of its
 * rules would accept what this program refuses. The version comes from the manifest,
 * so nothing in the file is read before its structure is known to be ours.
 */
export function hasExpectedObjects(db, migrations, version) {
  if (!Number.isInteger(version) || version < 1 || version > migrations.length) return false;
  const reference = new Database(':memory:');
  try {
    migrate(reference, { now: () => new Date(0), appVersion: 'reference', migrations: migrations.slice(0, version) });
    return JSON.stringify(objectsIn(db)) === JSON.stringify(objectsIn(reference));
  } finally {
    reference.close();
  }
}
