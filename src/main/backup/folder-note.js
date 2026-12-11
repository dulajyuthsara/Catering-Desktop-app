import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { writeJsonAtomically } from './files.js';

/**
 * The synced folder is a setting inside the database, which is of no use when the database
 * is lost. This note beside the local backups lets the recovery screen find the other copies,
 * and a restore keep the folder that this computer uses.
 */
const noteIn = (backupsDir) => path.join(backupsDir, 'synced-folder.json');
const schema = z.object({ folder: z.string() });

/** Empty if no folder is noted or the note cannot be read. */
export function readSyncedFolderNote(backupsDir) {
  try {
    return schema.parse(JSON.parse(readFileSync(noteIn(backupsDir), 'utf8'))).folder;
  } catch {
    return '';
  }
}

export function writeSyncedFolderNote(backupsDir, folder) {
  if (readSyncedFolderNote(backupsDir) !== folder) writeJsonAtomically(noteIn(backupsDir), { folder });
}
