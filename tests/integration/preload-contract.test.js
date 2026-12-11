import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import vm from 'node:vm';
import { buildRecoveryRegistry } from '../../src/main/ipc/recovery.ipc.js';
import { createTestApp } from '../helpers/test-app.js';

const source = readFileSync(new URL('../../src/preload/preload.cjs', import.meta.url), 'utf8');
const architecture = readFileSync(new URL('../../docs/SYSTEM_ARCHITECTURE.md', import.meta.url), 'utf8');

/** Reads a literal list from the source text, the way a reviewer would. */
function listIn(text, name) {
  const match = new RegExp(`^const ${name} = \\[([^\\]]*)\\];`, 'm').exec(text);
  assert.ok(match, `The preload must contain a plain list called ${name}`);
  return [...match[1].matchAll(/'([^']+)'/g)].map(([, value]) => value);
}

/** Runs the real preload with a stand-in for Electron. */
function loadPreload() {
  const exposed = {};
  const calls = [];
  const listeners = new Map();
  const electron = {
    contextBridge: { exposeInMainWorld: (name, value) => { exposed[name] = value; } },
    ipcRenderer: {
      invoke: (...args) => { calls.push(args); return Promise.resolve({ ok: true, data: null }); },
      on: (name, listener) => listeners.set(name, listener),
      removeListener: (name, listener) => { if (listeners.get(name) === listener) listeners.delete(name); },
    },
  };
  vm.runInNewContext(source, { require: (name) => { assert.equal(name, 'electron'); return electron; } });
  return { exposed, calls, listeners };
}

describe('preload (S-02, ADR 0002)', () => {
  test('offers exactly the operations that the main process defines', (t) => {
    const defined = new Set([
      ...createTestApp(t).registry.channels(), ...buildRecoveryRegistry({ recovery: {}, logger: {} }).channels(),
    ]);
    const listed = listIn(source, 'CHANNELS');
    const missing = [...defined].filter((channel) => !listed.includes(channel)).sort();
    const extra = listed.filter((channel) => !defined.has(channel));
    const lines = (channels) => channels.map((channel) => `\n  '${channel}',`).join('');
    assert.ok(missing.length === 0, `Add to CHANNELS in src/preload/preload.cjs:${lines(missing)}`);
    assert.ok(extra.length === 0, `Remove from CHANNELS in src/preload/preload.cjs:${lines(extra)}`);
    assert.deepEqual(listed, [...new Set(listed)], 'Each name once');
  });

  test('exposes named functions only, and each one is tied to its own channel', async () => {
    const { exposed, calls } = loadPreload();
    assert.deepEqual(Object.keys(exposed), ['api']);
    const names = Object.entries(exposed.api).filter(([module]) => module !== 'events')
      .flatMap(([module, actions]) => Object.keys(actions).map((action) => `${module}:${action}`));
    assert.deepEqual(names.sort(), listIn(source, 'CHANNELS').sort());
    await exposed.api.items.list({ page: 1 }, 'recovery:startEmpty');
    assert.deepEqual(calls, [['items:list', { page: 1 }]], 'a second argument goes nowhere');
    assert.doesNotMatch(source, /\.send\(|sendSync|ipcRenderer[,\s}]+\)/);
  });

  test('events are the agreed ones, carry data only, and can be stopped', () => {
    const { exposed, listeners } = loadPreload();
    const events = listIn(source, 'EVENTS');
    for (const name of events) assert.ok(architecture.includes(`| \`${name}\` |`), `${name} is not in section 4`);
    const received = [];
    const stop = exposed.api.events.on('navigate', (...args) => received.push(args));
    listeners.get('navigate')({ sender: 'secret' }, { route: 'rentals/returns' });
    assert.deepEqual(received, [[{ route: 'rentals/returns' }]]);
    stop();
    assert.equal(listeners.size, 0);
    assert.throws(() => exposed.api.events.on('items:list', () => {}), /Unknown event/);
  });
});
