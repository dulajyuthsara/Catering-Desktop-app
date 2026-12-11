import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from '../domain/errors.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
const FILE_PATTERN = /^(\d{4})_([a-z0-9_]+)\.sql$/;

/** Line endings are normalized, so a Git checkout cannot change a checksum. */
function checksum(sql) {
  return createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
}

export function loadMigrations(directory = MIGRATIONS_DIR) {
  const migrations = readdirSync(directory)
    .map((file) => ({ file, match: FILE_PATTERN.exec(file) }))
    .filter(({ match }) => match)
    .map(({ file, match }) => {
      const sql = readFileSync(path.join(directory, file), 'utf8');
      return { version: Number(match[1]), name: match[2], sql, checksum: checksum(sql) };
    })
    .sort((a, b) => a.version - b.version);
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) throw new Error(`Migration ${index + 1} is missing or duplicated`);
  });
  if (migrations.length === 0) throw new Error(`No migrations found in ${directory}`);
  return migrations;
}

function hasTable(db, name) {
  return db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(name) !== undefined;
}

export function appliedMigrations(db) {
  if (!hasTable(db, 'schema_migrations')) return [];
  return db.prepare('SELECT version, name, checksum FROM schema_migrations ORDER BY version').all();
}

export function schemaVersion(db) {
  return appliedMigrations(db).at(-1)?.version ?? 0;
}

export const latestVersion = (migrations = loadMigrations()) => migrations.at(-1).version;

/**
 * Says what has to happen before this program may use the database. Refuses a
 * database from a newer program, and one whose applied migrations were altered.
 */
export function planMigrations(db, migrations = loadMigrations()) {
  const applied = appliedMigrations(db);
  const current = applied.at(-1)?.version ?? 0;
  if (current > latestVersion(migrations)) {
    throw new AppError(
      'DATABASE_NEWER',
      'This data was saved by a newer version of the program. Install the newer version to open it. Nothing was changed.',
      { databaseVersion: current, programVersion: latestVersion(migrations) },
    );
  }
  for (const row of applied) {
    const known = migrations[row.version - 1];
    if (known.checksum !== row.checksum) {
      throw new AppError(
        'MIGRATION_CHANGED',
        'The data file does not match this version of the program. Contact TriVista Labs. Nothing was changed.',
        { version: row.version },
      );
    }
  }
  return { current, pending: migrations.slice(current) };
}

/**
 * Applies pending migrations. Each one commits together with its version row, so a
 * failure leaves the previous version complete. The caller makes the backup first (S-04).
 */
export function migrate(db, { now, appVersion, migrations = loadMigrations() }) {
  const { pending } = planMigrations(db, migrations);
  for (const migration of pending) {
    db.transaction(() => {
      // Backups are compared with this text word for word (SM-1). Never change it: `backup.test.js` pins it.
      db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL,
        applied_at TEXT NOT NULL, app_version TEXT NOT NULL) STRICT`);
      db.exec(migration.sql);
      db.prepare(`INSERT INTO schema_migrations (version, name, checksum, applied_at, app_version)
                  VALUES (?, ?, ?, ?, ?)`)
        .run(migration.version, migration.name, migration.checksum, now().toISOString(), appVersion);
      const violations = db.pragma('foreign_key_check');
      if (violations.length > 0) throw new Error(`Migration ${migration.version} broke ${violations.length} references`);
    }).immediate();
  }
  return { applied: pending.map((migration) => migration.version), version: schemaVersion(db) };
}
