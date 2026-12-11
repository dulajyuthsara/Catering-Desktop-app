import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { crc32, createDeflateRaw, createInflateRaw } from 'node:zlib';
import { writeAll } from './files.js';
import { damagedBackup, notABackup } from './problems.js';

/**
 * The small part of the ZIP format that a backup needs (ADR 0006). Windows Explorer can
 * open the result. The reader accepts only archives in exactly the form this writer
 * produces: it rebuilds every header and compares the bytes. Other names, paths, extra
 * entries, gaps, overlaps, encryption and ZIP64 are therefore all refused in one place.
 */

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const LOCAL_SIZE = 30;
const CENTRAL_SIZE = 46;
const END_SIZE = 22;
const VERSION = 20;
const DEFLATE = 8;
const CHUNK = 1024 * 1024;

/** Fields shared by both headers, from "version needed" to "extra length". */
function commonFields({ name, stamp, crc, compressedSize, size }) {
  const fields = Buffer.alloc(26);
  fields.writeUInt16LE(VERSION, 0);
  fields.writeUInt16LE(DEFLATE, 4);
  fields.writeUInt16LE(stamp.time, 6);
  fields.writeUInt16LE(stamp.date, 8);
  fields.writeUInt32LE(crc, 10);
  fields.writeUInt32LE(compressedSize, 14);
  fields.writeUInt32LE(size, 18);
  fields.writeUInt16LE(name.length, 22);
  return fields;
}

function signature(value) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}

const localHeader = (entry) => Buffer.concat([signature(LOCAL), commonFields(entry), Buffer.from(entry.name, 'ascii')]);

function centralHeader(entry) {
  const madeBy = Buffer.alloc(2);
  madeBy.writeUInt16LE(VERSION);
  const tail = Buffer.alloc(14); // no comment, first disk, no attributes
  tail.writeUInt32LE(entry.offset, 10);
  return Buffer.concat([signature(CENTRAL), madeBy, commonFields(entry), tail, Buffer.from(entry.name, 'ascii')]);
}

function endRecord(count, size, offset) {
  const bytes = Buffer.alloc(END_SIZE);
  bytes.writeUInt32LE(END, 0);
  bytes.writeUInt16LE(count, 8);
  bytes.writeUInt16LE(count, 10);
  bytes.writeUInt32LE(size, 12);
  bytes.writeUInt32LE(offset, 16);
  return bytes;
}

const dataStart = (entry) => entry.offset + LOCAL_SIZE + entry.name.length;

/**
 * Runs streams into `consume`. When something fails, `pipeline` may only say that it was
 * aborted, so the first real cause is kept: a full disk must not look like a damaged file.
 */
async function flow(stages, consume) {
  let cause = null;
  const keep = (error) => {
    if (error.name !== 'AbortError') cause ??= error;
  };
  for (const stage of stages) if (typeof stage !== 'function') stage.on('error', keep);
  try {
    await pipeline(...stages, async (chunks) => {
      try {
        for await (const chunk of chunks) await consume(chunk);
      } catch (error) {
        keep(error);
        throw error;
      }
    });
  } catch (error) {
    throw cause ?? error;
  }
}

/** ZIP keeps the time as the local clock reads: `20261208-143205`. */
function dosStamp(text) {
  const [year, month, day, hour, minute, second] = [[0, 4], [4, 6], [6, 8], [9, 11], [11, 13], [13, 15]]
    .map(([from, to]) => Number(text.slice(from, to)));
  return { date: ((year - 1980) << 9) | (month << 5) | day, time: (hour << 11) | (minute << 5) | (second >> 1) };
}

/** @param {{name: string, file?: string, bytes?: Buffer}[]} entries */
export async function writeZip(target, entries, { stamp }) {
  const handle = await open(target, 'wx');
  try {
    const written = [];
    let offset = 0;
    for (const { name, file, bytes } of entries) {
      const entry = { name, stamp: dosStamp(stamp), offset, crc: 0, size: 0, compressedSize: 0 };
      const source = file ? createReadStream(file, { highWaterMark: CHUNK }) : Readable.from([bytes]);
      await deflateInto(handle, entry, source);
      await writeAll(handle, localHeader(entry), offset);
      offset = dataStart(entry) + entry.compressedSize;
      written.push(entry);
    }
    const directory = Buffer.concat(written.map(centralHeader));
    await writeAll(handle, Buffer.concat([directory, endRecord(written.length, directory.length, offset)]), offset);
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function deflateInto(handle, entry, source) {
  const measure = async function* measure(chunks) {
    for await (const chunk of chunks) {
      entry.crc = crc32(chunk, entry.crc);
      entry.size += chunk.length;
      yield chunk;
    }
  };
  await flow([source, measure, createDeflateRaw({ level: 6 })], async (chunk) => {
    await writeAll(handle, chunk, dataStart(entry) + entry.compressedSize);
    entry.compressedSize += chunk.length;
  });
}

/**
 * Opens an untrusted archive.
 * @param {Record<string, number>} limits the only names allowed, in order, with their largest size
 */
export async function openZip(file, limits) {
  const handle = await open(file, 'r');
  try {
    const entries = await readEntries(handle, Object.entries(limits));
    return {
      read: (name) => readEntry(handle, entries.get(name)),
      /** The size the archive announces, known before anything is unpacked. */
      sizeOf: (name) => entries.get(name).size,
      /** Calls `onChunk` for each piece and returns the size and SHA-256 of the whole content. */
      stream: (name, onChunk) => inflateEntry(handle, entries.get(name), onChunk),
      close: () => handle.close(),
    };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

async function readExactly(handle, length, position) {
  const buffer = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const { bytesRead } = await handle.read(buffer, done, length - done, position + done);
    if (bytesRead === 0) return null;
    done += bytesRead;
  }
  return buffer;
}

async function readEntries(handle, limits) {
  const { size } = await handle.stat();
  const firstName = limits[0][0];
  const start = await readExactly(handle, LOCAL_SIZE + firstName.length, 0);
  // A cut-off backup still starts like one, and staff should hear "damaged", not "wrong file".
  const looksOurs = start?.readUInt32LE(0) === LOCAL && start.toString('latin1', LOCAL_SIZE) === firstName;
  const refuse = looksOurs ? damagedBackup : notABackup;

  const directorySize = limits.reduce((sum, [name]) => sum + CENTRAL_SIZE + name.length, 0);
  const directoryOffset = size - END_SIZE - directorySize;
  if (directoryOffset <= 0) throw refuse('too short');
  const end = await readExactly(handle, END_SIZE, size - END_SIZE);
  if (!end?.equals(endRecord(limits.length, directorySize, directoryOffset))) throw refuse('no valid end record');

  const directory = await readExactly(handle, directorySize, directoryOffset);
  const entries = new Map();
  let position = 0;
  let offset = 0;
  for (const [name, maxBytes] of limits) {
    const header = directory.subarray(position, position + CENTRAL_SIZE + name.length);
    const entry = parseCentral(header, name);
    if (entry.offset !== offset || !header.equals(centralHeader(entry))) throw refuse(`unexpected directory entry for ${name}`);
    if (entry.size === 0 || entry.size > maxBytes || entry.compressedSize === 0) throw refuse(`unexpected size of ${name}`);
    offset = dataStart(entry) + entry.compressedSize;
    if (offset > directoryOffset) throw refuse(`${name} is cut off`);
    const local = await readExactly(handle, LOCAL_SIZE + name.length, entry.offset);
    if (!local?.equals(localHeader(entry))) throw refuse(`headers of ${name} differ`);
    entries.set(name, entry);
    position += header.length;
  }
  if (offset !== directoryOffset) throw refuse('unexpected data between the entries');
  return entries;
}

/** Only the values. Everything else in the header is checked by building it again. */
function parseCentral(header, name) {
  return {
    name,
    stamp: { time: header.readUInt16LE(12), date: header.readUInt16LE(14) },
    crc: header.readUInt32LE(16),
    compressedSize: header.readUInt32LE(20),
    size: header.readUInt32LE(24),
    offset: header.readUInt32LE(42),
  };
}

async function readEntry(handle, entry) {
  const chunks = [];
  await inflateEntry(handle, entry, (chunk) => { chunks.push(chunk); });
  return Buffer.concat(chunks);
}

/** Stops as soon as the content is longer than announced, so a small file cannot fill the disk. */
async function inflateEntry(handle, entry, onChunk) {
  const start = dataStart(entry);
  const source = handle.createReadStream({ start, end: start + entry.compressedSize - 1, autoClose: false, highWaterMark: CHUNK });
  const inflate = createInflateRaw({ chunkSize: CHUNK });
  const hash = createHash('sha256');
  let size = 0;
  let crc = 0;
  try {
    await flow([source, inflate], async (chunk) => {
      size += chunk.length;
      if (size > entry.size) throw damagedBackup(`${entry.name} is longer than announced`);
      crc = crc32(chunk, crc);
      hash.update(chunk);
      await onChunk(chunk);
    });
  } catch (error) {
    if (/^Z_|^ERR_STREAM_PREMATURE/.test(String(error.code))) throw damagedBackup(`${entry.name}: ${error.code}`);
    throw error;
  }
  if (size !== entry.size || crc !== entry.crc || inflate.bytesWritten !== entry.compressedSize) {
    throw damagedBackup(`${entry.name} does not match its checksum`);
  }
  return { size, sha256: hash.digest('hex') };
}
