import { openBackup, packSnapshot, readManifest } from './archive.js';
import { publish } from './files.js';
import { checkInPlace, prepareRecords, takeSnapshot } from './records.js';
import { prune } from './retention.js';

/**
 * Work that takes long: checking, hashing, packing and copying. Each job takes and returns
 * plain data, so it can run in the worker thread or, in tests, directly.
 */
export const jobs = {
  packSnapshot,
  readManifest,
  openBackup,
  publish: (input) => publish(input),
  prune,
  takeSnapshot,
  prepareRecords,
  checkInPlace,
};
