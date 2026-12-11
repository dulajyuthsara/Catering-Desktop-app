/** Makes the invented records once. Every test works on a copy. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');

export default function prepare() {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-e2e-'));
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/seed-dev.mjs'), `--data-dir=${path.join(folder, 'template')}`], { stdio: 'pipe' });
  process.env.LAKSHITHA_E2E_FOLDER = folder;
  return () => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
