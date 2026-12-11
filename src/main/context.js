import { createHash } from 'node:crypto';
import { toBusinessDate } from '../shared/dates.js';
import { AppError } from './domain/errors.js';

/** Text the database raises when a constraint protects stock. */
const STOCK_CONSTRAINTS = /on_hand_qty >= 0|damaged_qty >= 0|out_qty >= 0/;

/**
 * Shared tools for services: the clock, the acting operator, one way to open a
 * transaction, one way to write the activity log, and one way to make a request safe
 * to repeat. Created once per open database.
 */
export function createContext({ db, clock = () => new Date(), workstation = 'office', onCommitted = () => {} }) {
  const statements = new Map();
  let operator = null;
  let changedInTransaction = false;

  const context = {
    db,
    workstation,
    now: clock,
    timestamp: () => clock().toISOString(),
    today: () => toBusinessDate(clock()),

    /** Prepares each SQL text once. SQL is always a constant from a repository. */
    sql(text) {
      let statement = statements.get(text);
      if (!statement) {
        statement = db.prepare(text);
        statements.set(text, statement);
      }
      return statement;
    },

    /** PC-15: a name on records, not proof of identity, unless sign-in is switched on. */
    setOperator(name) {
      operator = name;
    },
    get operatorName() {
      return operator;
    },
    requireOperator() {
      if (!operator) {
        throw new AppError('NO_OPERATOR', 'Choose who is using the program before saving. Nothing was saved.');
      }
      return operator;
    },

    /**
     * Runs a change in one IMMEDIATE transaction, so a check and its write cannot be
     * separated. A service called from another service joins the open transaction.
     * Never use `await` inside: the transaction would commit too early.
     */
    write(change) {
      if (db.inTransaction) return change();
      changedInTransaction = false;
      let result;
      try {
        result = db.transaction(change).immediate();
      } catch (error) {
        throw translateDatabaseError(error);
      }
      if (result instanceof Promise) throw new Error('A transaction must not be asynchronous');
      if (changedInTransaction) onCommitted();
      return result;
    },

    /** Reads several tables at one moment, so figures on one screen agree. */
    read(query) {
      return db.inTransaction ? query() : db.transaction(query).deferred();
    },

    /**
     * Makes a request safe to repeat. The form creates `requestId` when it opens. If
     * the same ID arrives again after a double click or a restart, the first result is
     * returned and nothing is written twice.
     */
    once(action, { requestId, ...payload }, change) {
      if (!requestId) throw new Error(`${action} needs a request ID`);
      const payloadHash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
      return context.write(() => {
        const earlier = context.sql(
          'SELECT action, payload_hash, result_json FROM processed_requests WHERE request_id = ?',
        ).get(requestId);
        if (earlier) {
          if (earlier.action !== action || earlier.payload_hash !== payloadHash) {
            throw new AppError(
              'REQUEST_REUSED',
              'This form was already saved with different details. Nothing more was saved. Close it and open it again.',
            );
          }
          return JSON.parse(earlier.result_json);
        }
        const result = change();
        context.sql(`INSERT INTO processed_requests (request_id, action, payload_hash, result_json, created_at)
                     VALUES (?, ?, ?, ?, ?)`)
          .run(requestId, action, payloadHash, JSON.stringify(result ?? null), context.timestamp());
        return result;
      });
    },

    /** S-03: the entry commits with the change it describes, or not at all. */
    audit({ action, entityType, entityId = null, entityRef = '', summary, before = null, after = null, reason = '' }) {
      if (!db.inTransaction) throw new Error(`Audit entry ${action} must be written inside its transaction`);
      changedInTransaction = true;
      context.sql(`INSERT INTO activity_logs
          (action, entity_type, entity_id, entity_ref, summary, before_json, after_json, reason, operator, workstation, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(
          action, entityType, entityId, entityRef, summary,
          before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null,
          reason, operator ?? 'System', workstation, context.timestamp(),
        );
    },

    /** Takes the next number inside the caller's transaction, so a failure leaves no gap. */
    nextNumber(sequence) {
      if (!db.inTransaction) throw new Error('Numbers are assigned inside a transaction');
      const row = context.sql(`UPDATE number_sequences SET last_value = last_value + 1 WHERE name = ?
                               RETURNING prefix, padding, last_value`).get(sequence);
      if (!row) throw new Error(`Unknown number sequence: ${sequence}`);
      return { sequence: row.last_value, text: `${row.prefix}${String(row.last_value).padStart(row.padding, '0')}` };
    },
  };
  return context;
}

/** Constraints are the last line of defence. If one is reached, say so plainly. */
function translateDatabaseError(error) {
  const code = String(error?.code ?? '');
  if (!code.startsWith('SQLITE_')) return error;
  if (code === 'SQLITE_FULL') {
    return new AppError('DISK_FULL', 'The disk is full, so the record was not saved. Free some space and try again.');
  }
  if (code.startsWith('SQLITE_BUSY')) {
    return new AppError('DATABASE_BUSY', 'The data file is busy, so the record was not saved. Try again in a moment.');
  }
  if (code.startsWith('SQLITE_IOERR') || code === 'SQLITE_READONLY') {
    return new AppError('DATABASE_UNAVAILABLE', 'The data file could not be written, so the record was not saved.');
  }
  if (code === 'SQLITE_CONSTRAINT_CHECK' && STOCK_CONSTRAINTS.test(error.message)) {
    return new AppError('NOT_ENOUGH_STOCK', 'There are not enough units for this. Nothing was saved.');
  }
  return error;
}
