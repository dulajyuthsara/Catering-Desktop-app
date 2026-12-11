import { toRecord, toRecords } from './query.js';

export function createSettingsRepository(context) {
  return {
    read(key) {
      const row = context.sql('SELECT value_json FROM business_settings WHERE key = ?').get(key);
      return row ? JSON.parse(row.value_json) : null;
    },

    write: (key, value, updatedBy) => context.sql(
      `INSERT INTO business_settings (key, value_json, updated_at, updated_by) VALUES (:key, :value, :now, :updatedBy)
       ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at,
         updated_by = excluded.updated_by`,
    ).run({ key, value: JSON.stringify(value), now: context.timestamp(), updatedBy }),

    saveAsset: ({ hash, mime, bytes }) => context.sql(
      'INSERT INTO assets (hash, mime, bytes, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (hash) DO NOTHING',
    ).run(hash, mime, bytes, context.timestamp()),

    findAsset: (hash) => context.sql('SELECT hash, mime, bytes FROM assets WHERE hash = ?').get(hash) ?? null,

    sequence: (name) => toRecord(context.sql(
      'SELECT name, prefix, padding, last_value FROM number_sequences WHERE name = ?',
    ).get(name)),

    moveSequence: (name, lastValue) => context.sql(
      'UPDATE number_sequences SET last_value = ? WHERE name = ?',
    ).run(lastValue, name).changes,

    setPrefix: (name, prefix) => context.sql(
      'UPDATE number_sequences SET prefix = ? WHERE name = ?',
    ).run(prefix, name).changes,

    operators: () => toRecords(context.sql(
      `SELECT id, name, active, password_hash IS NOT NULL AS has_password, created_at
       FROM operators ORDER BY active DESC, name`,
    ).all()),

    findOperator: (id) => toRecord(context.sql('SELECT id, name, active, password_hash FROM operators WHERE id = ?').get(id)),

    findOperatorByName: (name) => toRecord(context.sql('SELECT id, name, active FROM operators WHERE name = ?').get(name)),

    insertOperator: ({ name, passwordHash = null }) => Number(context.sql(
      'INSERT INTO operators (name, password_hash, created_at, updated_at) VALUES (:name, :passwordHash, :now, :now)',
    ).run({ name, passwordHash, now: context.timestamp() }).lastInsertRowid),

    updateOperator: ({ id, name, active }) => context.sql(
      'UPDATE operators SET name = ?, active = ?, updated_at = ? WHERE id = ?',
    ).run(name, active ? 1 : 0, context.timestamp(), id).changes,

    setPassword: (id, passwordHash) => context.sql(
      'UPDATE operators SET password_hash = ?, updated_at = ? WHERE id = ?',
    ).run(passwordHash, context.timestamp(), id).changes,
  };
}
