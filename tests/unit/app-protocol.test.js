import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { createDocumentStore, createProtocolHandler, DOCUMENT_POLICY, UI_POLICY } from '../../src/main/app/protocol.js';

const HASH = 'a'.repeat(64);

function createHandler(t) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-protocol-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const rendererDir = path.join(folder, 'renderer');
  const sharedDir = path.join(folder, 'shared');
  for (const directory of [rendererDir, sharedDir, path.join(folder, 'renderer-private'), path.join(rendererDir, 'styles')]) mkdirSync(directory);
  const files = {
    'renderer/index.html': '<!doctype html>', 'renderer/app.js': 'export {};', 'renderer/styles/main.css': 'a{}',
    'renderer/font.woff2': 'font', 'renderer/icons.svg': '<svg/>', 'renderer/notes.db': 'secret',
    'shared/money.js': 'export {};', 'secret.js': 'secret', 'renderer-private/secret.js': 'secret',
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(folder, name), text);
  const documents = createDocumentStore(2);
  const handle = createProtocolHandler({
    documents, rendererDir, sharedDir, logger: { warn() {}, error() {} },
    findLogo: (hash) => (hash === HASH ? { mime: 'image/png', bytes: Buffer.from('logo') } : null),
  });
  return { documents, get: (url, method = 'GET') => handle({ url, method }) };
}

describe('app:// protocol', () => {
  test('serves the interface with the right type and the policy', async (t) => {
    const { get } = createHandler(t);
    const expected = {
      'app://ui/': 'text/html; charset=utf-8', 'app://ui/app.js': 'text/javascript; charset=utf-8',
      'app://ui/styles/main.css': 'text/css; charset=utf-8', 'app://ui/font.woff2': 'font/woff2',
      'app://ui/icons.svg': 'image/svg+xml; charset=utf-8', 'app://ui/shared/money.js': 'text/javascript; charset=utf-8',
      'app://ui/app.js?v=1#part': 'text/javascript; charset=utf-8',
    };
    for (const [url, type] of Object.entries(expected)) {
      const response = await get(url);
      assert.equal(response.status, 200, url);
      assert.equal(response.headers.get('content-type'), type, url);
      assert.equal(response.headers.get('content-security-policy'), UI_POLICY, url);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff', url);
    }
  });

  test('never leaves its folders, however the way out is written', async (t) => {
    const { get } = createHandler(t);
    const attempts = [
      '../secret.js', '..%2fsecret.js', '..%2Fsecret.js', '%2e%2e/secret.js', '%2e%2e%2fsecret.js', '..%5csecret.js', '..\\secret.js',
      'styles/..%2f..%2fsecret.js', 'shared/..%2fsecret.js', 'shared/..%2f..%2fsecret.js', '..%2frenderer-private%2fsecret.js',
      'C:%2fWindows%2fwin.ini', '%2f%2fserver%2fshare%2fa.js', '%00app.js', 'app.js%00.css', '%E0%A4%A', 'app.js::$DATA',
    ];
    for (const attempt of attempts) {
      const response = await get(`app://ui/${attempt}`);
      assert.equal(response.status, 404, attempt);
      assert.equal(await response.text(), '', attempt);
      assert.equal(response.headers.get('content-security-policy'), UI_POLICY, attempt);
    }
  });

  test('refuses other file types, hosts, methods and missing files', async (t) => {
    const { get } = createHandler(t);
    for (const url of ['app://ui/notes.db', 'app://ui/missing.js', 'app://ui/styles/', 'app://other/app.js', 'app://ui:81/app.js']) {
      assert.equal((await get(url)).status, 404, url);
    }
    assert.equal((await get('app://ui/app.js', 'POST')).status, 405);
  });

  test('serves stored logos by hash only', async (t) => {
    const { get } = createHandler(t);
    const logo = await get(`app://ui/logo/${HASH}`);
    assert.equal(logo.headers.get('content-type'), 'image/png');
    assert.equal(await logo.text(), 'logo');
    for (const name of ['b'.repeat(64), 'A'.repeat(64), '', "' OR 1=1", `${HASH}/x`]) {
      assert.equal((await get(`app://ui/logo/${name}`)).status, 404, name);
    }
  });

  test('documents allow no script, are not cached, and only a few are kept', async (t) => {
    const { documents, get } = createHandler(t);
    const [first, second, third] = ['<p>1</p>', '<p>2</p>', '<p>3</p>'].map((html) => documents.put(html));
    assert.match(first, /^app:\/\/document\/[0-9a-f]{48}$/);
    assert.equal((await get(first)).status, 404, 'the oldest is dropped');
    assert.equal(await (await get(second)).text(), '<p>2</p>');
    const response = await get(third);
    assert.equal(response.headers.get('content-security-policy'), DOCUMENT_POLICY);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    documents.clear();
    assert.equal((await get(third)).status, 404);
  });

  test('the policies say what the architecture says', () => {
    assert.equal(UI_POLICY, "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-src app://document; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    assert.match(DOCUMENT_POLICY, /script-src 'none'/);
    assert.doesNotMatch(UI_POLICY + DOCUMENT_POLICY, /unsafe-eval|https?:|\*/);
    assert.doesNotMatch(UI_POLICY, /unsafe-inline/);
  });
});
