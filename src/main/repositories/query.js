import { LIMITS } from '../../shared/constants.js';

/**
 * Helpers for repositories. SQL text is always built from constants in repository
 * files. Values are always bound. Sort columns come from a fixed map.
 */

const camelNames = new Map();

function camelName(column) {
  let name = camelNames.get(column);
  if (!name) {
    name = column.replace(/_([a-z0-9])/g, (_, letter) => letter.toUpperCase());
    camelNames.set(column, name);
  }
  return name;
}

/** snake_case columns to camelCase properties. */
export function toRecord(row) {
  if (!row) return null;
  const record = {};
  for (const column of Object.keys(row)) record[camelName(column)] = row[column];
  return record;
}

export const toRecords = (rows) => rows.map(toRecord);

/**
 * Joins the conditions that apply. Each entry is `[applies, sql, params]`, where `sql`
 * is a constant and `params` holds the values it binds.
 */
export function buildWhere(conditions) {
  const active = conditions.filter(([applies]) => applies);
  return {
    where: active.length > 0 ? `WHERE ${active.map(([, sql]) => `(${sql})`).join(' AND ')}` : '',
    params: Object.assign({}, ...active.map(([, , params]) => params ?? {})),
  };
}

/** Chooses ORDER BY from a fixed map. An unknown key falls back to the default. */
export function buildOrder(sorts, { sort, direction } = {}, fallback) {
  const column = Object.hasOwn(sorts, sort ?? '') ? sorts[sort] : null;
  if (!column) return `ORDER BY ${fallback}`;
  return `ORDER BY ${column} ${direction === 'desc' ? 'DESC' : 'ASC'}, ${fallback}`;
}

export function pageOf({ page = 1, pageSize = 25 } = {}) {
  const size = Math.min(Math.max(pageSize, 1), LIMITS.pageSize);
  const number = Math.max(page, 1);
  return { page: number, pageSize: size, offset: (number - 1) * size };
}

/**
 * One page of rows and the full count, read at the same moment. `countFrom` may leave out a
 * join that adds columns only: one that neither the conditions use nor can add or remove rows.
 */
export function listPage(context, { select, from, countFrom = from, conditions, order, filter, params: extraParams = {} }) {
  const { where, params } = buildWhere(conditions);
  const { page, pageSize, offset } = pageOf(filter);
  const values = { ...extraParams, ...params };
  return context.read(() => ({
    rows: toRecords(context.sql(`SELECT ${select} FROM ${from} ${where} ${order} LIMIT :limit OFFSET :offset`)
      .all({ ...values, limit: pageSize, offset })),
    total: context.sql(`SELECT COUNT(*) AS n FROM ${countFrom} ${where}`).get(values).n,
    page,
    pageSize,
  }));
}

/** The same page shape for lists that are filtered or sorted after a calculation. */
export function pageArray(rows, filter) {
  const { page, pageSize, offset } = pageOf(filter);
  return { rows: rows.slice(offset, offset + pageSize), total: rows.length, page, pageSize };
}
