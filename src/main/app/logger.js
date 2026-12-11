import { appendFileSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 1024 * 1024;
const FILES = 5;
const MAX_TEXT = 300;
const MAX_STACK = 4000;
const WAITING_LINES = 100;

/** Names that could carry customer details or secrets. Their values never reach the file. */
const PRIVATE_KEYS = /^(payload|input|params|values|customer\w*|phone\w*|address|email|notes?|password\w*|recovery\w*|operator\w*|\w*hash)$/i;

/**
 * The technical log: JSON lines, at most 5 files of 1 MB. It carries codes, channels and
 * record IDs. Objects are refused, so a whole record cannot be logged by mistake.
 */
export function createLogger({ clock = () => new Date(), maxBytes = MAX_BYTES } = {}) {
  let directory = null;
  const waiting = [];

  function append(line) {
    if (!directory) {
      waiting.push(line);
      if (waiting.length > WAITING_LINES) waiting.shift();
      return;
    }
    try {
      rotate(directory, maxBytes, Buffer.byteLength(line));
      appendFileSync(path.join(directory, fileName(0)), line);
    } catch {
      // A full disk must not turn one problem into two. The caller still reports the first one.
    }
  }

  const write = (level) => (message, data = {}) => append(
    `${JSON.stringify({ at: clock().toISOString(), level, message: clean(String(message)), ...cleanData(data) })}\n`,
  );

  return {
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    /** Lines written before the data folder was known are kept and stored now. */
    useFolder(folder) {
      mkdirSync(folder, { recursive: true });
      directory = folder;
      for (const line of waiting.splice(0)) append(line);
    },
  };
}

const fileName = (index) => (index === 0 ? 'program.log' : `program.${index}.log`);

function rotate(directory, maxBytes, incoming) {
  const size = statSync(path.join(directory, fileName(0)), { throwIfNoEntry: false })?.size ?? 0;
  if (size === 0 || size + incoming <= maxBytes) return;
  rmSync(path.join(directory, fileName(FILES - 1)), { force: true });
  for (let index = FILES - 2; index >= 0; index -= 1) {
    const from = path.join(directory, fileName(index));
    if (statSync(from, { throwIfNoEntry: false })) renameSync(from, path.join(directory, fileName(index + 1)));
  }
}

function cleanData(data) {
  const result = {};
  for (const [key, value] of Object.entries(data ?? {})) {
    if (value === undefined) continue;
    if (PRIVATE_KEYS.test(key)) result[key] = '[removed]';
    else if (key === 'stack') result.stack = cleanStack(String(value));
    else if (value === null || typeof value === 'number' || typeof value === 'boolean') result[key] = value;
    else if (typeof value === 'string') result[key] = clean(value);
    else result[key] = '[removed]';
  }
  return result;
}

/** An error text may quote what staff typed (JSON.parse does), or contain a phone number. */
function clean(text) {
  return text
    .replace(/"[^"]*"/g, '"..."')
    .replace(/\+?\d[\d -]{7,}\d/g, (digits) => (/^\d{4}-\d{2}-\d{2}$/.test(digits) ? digits : '#'))
    .slice(0, MAX_TEXT);
}

/** Keeps the code locations and cleans the message before them. */
function cleanStack(stack) {
  const start = stack.search(/\n\s+at /);
  const message = start === -1 ? stack : stack.slice(0, start);
  const locations = start === -1 ? '' : stack.slice(start);
  return `${clean(message)}${locations}`.slice(0, MAX_STACK);
}
