import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { acquireDataLock } from '../../src/main/app/data-lock.js';

const LOCK_MODULE = new URL('../../src/main/app/data-lock.js', import.meta.url).href;

/**
 * A second process, as it would be for another signed-in Windows user. It ignores the returned
 * lock on purpose: the garbage collector once released it that way.
 */
async function holdInAnotherProcess(t, file) {
  const script = `import { acquireDataLock } from ${JSON.stringify(LOCK_MODULE)};
    acquireDataLock(process.argv[1]); globalThis.gc(); process.stdout.write('held'); setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ['--expose-gc', '--input-type=module', '-e', script, file], { stdio: ['ignore', 'pipe', 'inherit'] });
  const ended = once(child, 'exit');
  const end = () => {
    child.kill('SIGKILL');
    return ended;
  };
  t.after(end);
  const [text] = await once(child.stdout, 'data');
  assert.equal(String(text), 'held');
  return end;
}

describe('data lock between Windows accounts (ADR 0005)', () => {
  test('a second process is refused, and gets in when the first one ends or crashes', async (t) => {
    const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-lock-'));
    const file = path.join(folder, 'instance.lock.db');
    const crash = await holdInAnotherProcess(t, file);
    // Registered after the one that ends the other process, because an open file cannot be removed.
    t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
    assert.throws(() => acquireDataLock(file), (error) => {
      assert.equal(error.code, 'DATA_IN_USE');
      assert.match(error.message, /another Windows account.*Your records are safe/);
      return true;
    });

    await crash();
    const lock = acquireDataLock(file);
    assert.throws(() => acquireDataLock(file), { code: 'DATA_IN_USE' });
    lock.release();
    lock.release();
    acquireDataLock(file).release();
  });

  test('a folder that cannot be used is not reported as a second user', () => {
    assert.throws(() => acquireDataLock(path.join(os.tmpdir(), 'lakshitha-no-such-folder', 'x.db')), { code: 'DATA_FOLDER_UNUSABLE' });
  });
});
