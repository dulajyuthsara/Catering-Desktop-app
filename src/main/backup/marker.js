import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { writeJsonAtomically } from './files.js';

/** The same limit as the invoice numbering setting. A damaged file cannot push numbers beyond it. */
export const MAX_SEQUENCE = 999_999_999;

const schema = z.object({
  createdAt: z.string(),
  appVersion: z.string(),
  highestInvoice: z.int().min(0).max(MAX_SEQUENCE).default(0),
});

/**
 * `installation.json` shows that records existed here (S-07). It also remembers the highest
 * invoice number outside the database, so that a restore after a total loss of the database
 * still does not give a customer's number to someone else (F-03).
 *
 * Returns null if it is missing or cannot be read.
 */
export function readMarker(file) {
  try {
    const parsed = schema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeMarker(file, { createdAt, appVersion, highestInvoice = 0 }) {
  writeJsonAtomically(file, { createdAt, appVersion, highestInvoice });
}

/** The number only ever goes up. Returns what the marker holds now. */
export function raiseMarker(file, { now, appVersion, highestInvoice }) {
  const marker = readMarker(file);
  if (marker && marker.highestInvoice >= highestInvoice) return marker.highestInvoice;
  writeMarker(file, { createdAt: marker?.createdAt ?? now, appVersion, highestInvoice });
  return highestInvoice;
}
