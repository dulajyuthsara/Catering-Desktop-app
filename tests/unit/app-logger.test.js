import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../../src/main/app/logger.js';
import { createRegistry } from '../../src/main/ipc/registry.js';
import { strict, z } from '../../src/main/ipc/fields.js';

function temporary(t) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-log-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

const read = (folder) => readdirSync(folder).map((file) => readFileSync(path.join(folder, file), 'utf8')).join('');

describe('technical log', () => {
  test('writes JSON lines and keeps what happened before the folder was known', (t) => {
    const folder = temporary(t);
    const logger = createLogger({ clock: () => new Date('2026-12-08T04:30:00Z') });
    logger.info('Early', { from: 0 });
    logger.useFolder(folder);
    logger.warn('Later', { code: 'EBUSY', channel: 'items:create', today: '2026-12-08' });
    assert.deepEqual(read(folder).trim().split('\n').map((line) => JSON.parse(line)), [
      { at: '2026-12-08T04:30:00.000Z', level: 'info', message: 'Early', from: 0 },
      { at: '2026-12-08T04:30:00.000Z', level: 'warn', message: 'Later', code: 'EBUSY', channel: 'items:create', today: '2026-12-08' },
    ]);
  });

  test('keeps five files and no more', (t) => {
    const folder = temporary(t);
    const logger = createLogger({ maxBytes: 500 });
    logger.useFolder(folder);
    for (let count = 0; count < 100; count += 1) logger.info('Line', { count });
    assert.deepEqual(readdirSync(folder).sort(), ['program.1.log', 'program.2.log', 'program.3.log', 'program.4.log', 'program.log']);
    for (const file of readdirSync(folder)) assert.ok(statSync(path.join(folder, file)).size <= 500);
    assert.match(readFileSync(path.join(folder, 'program.log'), 'utf8'), /"count":99/);
  });

  test('drops objects, private names and quoted text', (t) => {
    const folder = temporary(t);
    const logger = createLogger();
    logger.useFolder(folder);
    logger.error('Called 077 123 4567', {
      payload: 'Kamal', input: { name: 'Kamal' }, password: 'secret1', phone: '0771234567', recoveryCode: 'ABCD', record: { name: 'Kamal' },
      stack: 'SyntaxError: "Kamal Perera" is not valid JSON, +94 77 123 4567\n    at parse (file.js:1:2)',
    });
    const text = read(folder);
    assert.doesNotMatch(text, /Kamal|secret1|4567|ABCD/);
    assert.match(text, /at parse \(file\.js:1:2\)/);
  });

  test('a failing operation leaves nothing of its input in the log', async (t) => {
    const folder = temporary(t);
    const logger = createLogger();
    logger.useFolder(folder);
    const registry = createRegistry({ logger });
    registry.define('test:fail', strict({ name: z.string(), phone: z.string() }), ({ name }) => JSON.parse(name));
    const result = await registry.call('test:fail', { name: 'Nimali Wickramasinghe', phone: '0715550102' });
    assert.equal(result.error.code, 'UNEXPECTED');
    const text = read(folder);
    assert.match(text, new RegExp(result.error.details.reference));
    assert.match(text, /test:fail/);
    assert.doesNotMatch(text, /Nimali|Wickramasinghe|0715550102/);
  });

  test('a log that cannot be written does not cause a second problem', (t) => {
    const folder = temporary(t);
    const logger = createLogger();
    logger.useFolder(path.join(folder, 'logs'));
    rmSync(path.join(folder, 'logs'), { recursive: true });
    assert.doesNotThrow(() => logger.error('Nowhere to write'));
  });
});
