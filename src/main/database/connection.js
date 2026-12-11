import Database from 'better-sqlite3';

/**
 * Settings every connection must have. `synchronous = FULL` (2) is deliberate: in
 * WAL mode NORMAL can lose the last committed payment when the power fails.
 */
const PRAGMAS = [
  ['foreign_keys', 'ON', 1],
  ['journal_mode', 'WAL', 'wal'],
  ['synchronous', 'FULL', 2],
  ['busy_timeout', '5000', 5000],
  ['trusted_schema', 'OFF', 0],
  ['recursive_triggers', 'ON', 1],
];

/** Opens the live database and refuses to continue if any protection is off. */
export function openDatabase(file, { mustExist = true } = {}) {
  const db = new Database(file, { fileMustExist: mustExist });
  try {
    for (const [name, value, expected] of PRAGMAS) {
      db.pragma(`${name} = ${value}`);
      const actual = db.pragma(name, { simple: true });
      if (actual !== expected) throw new Error(`Pragma ${name} is ${actual}, expected ${expected}`);
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

/** Opens a snapshot or a suspect file for checking only. Nothing is written. */
export function openReadOnly(file) {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  db.pragma('trusted_schema = OFF');
  db.pragma('query_only = ON');
  return db;
}
