import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createIpcBridge, isOwnPage } from '../../src/main/app/ipc-bridge.js';

const contents = { isDestroyed: () => false };
const own = { sender: contents, senderFrame: { parent: null, url: 'app://ui/#/bookings' } };

const strangers = {
  'another window': { ...own, sender: { isDestroyed: () => false } },
  'a frame inside the page': { ...own, senderFrame: { parent: {}, url: 'app://ui/' } },
  'a document': { ...own, senderFrame: { parent: null, url: 'app://document/abc' } },
  'a website': { ...own, senderFrame: { parent: null, url: 'https://example.com/' } },
  'a similar address': { ...own, senderFrame: { parent: null, url: 'app://ui.example.com/' } },
  'a local file': { ...own, senderFrame: { parent: null, url: 'file:///C:/app/index.html' } },
  'a frame that is gone': { ...own, senderFrame: null },
  'an empty address': { ...own, senderFrame: { parent: null, url: '' } },
};

describe('sender check (S-02)', () => {
  test('accepts only the top frame of the own window', () => {
    assert.equal(isOwnPage(own, contents), true);
    for (const [name, event] of Object.entries(strangers)) assert.equal(isOwnPage(event, contents), false, name);
    assert.equal(isOwnPage(own, null), false, 'no window');
    const closed = { isDestroyed: () => true };
    assert.equal(isOwnPage({ ...own, sender: closed }, closed), false, 'closed window');
  });

  test('a stranger gets a refusal and the operation never runs', async () => {
    const handlers = new Map();
    const calls = [];
    const warnings = [];
    const bridge = createIpcBridge({
      ipcMain: { handle: (channel, handler) => { assert.ok(!handlers.has(channel)); handlers.set(channel, handler); } },
      getContents: () => contents, logger: { warn: (message, data) => warnings.push({ message, data }) },
      call: async (...args) => { calls.push(args); return { ok: true, data: 1 }; },
    });
    bridge.connect(['items:list', 'items:create']);
    bridge.connect(['items:create', 'recovery:retry']);
    assert.deepEqual([...handlers.keys()], ['items:list', 'items:create', 'recovery:retry']);

    for (const event of Object.values(strangers)) {
      const result = await handlers.get('items:create')(event, { phone: '0771234567' });
      assert.equal(result.ok, false);
      assert.equal(result.error.code, 'NOT_ALLOWED');
    }
    assert.equal(calls.length, 0);
    assert.doesNotMatch(JSON.stringify(warnings), /0771234567/);

    assert.deepEqual(await handlers.get('items:create')(own, { a: 1 }), { ok: true, data: 1 });
    assert.deepEqual(calls, [['items:create', { a: 1 }]]);
  });
});
