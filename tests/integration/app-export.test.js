import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { createDesktop } from '../../src/main/app/desktop.js';
import { saveExport } from '../../src/main/app/export-file.js';
import { createTestApp } from '../helpers/test-app.js';

function folders(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-export-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const recordsFolder = path.join(root, 'data');
  const documents = path.join(root, 'documents');
  mkdirSync(recordsFolder);
  mkdirSync(documents);
  return { recordsFolder, documents };
}

/** The real desktop adapter. Only the Windows dialogs are replaced. */
function withDesktop(t) {
  const desktop = {};
  const app = createTestApp(t, { desktop });
  const { recordsFolder, documents } = folders(t);
  const asked = { file: null, offered: null, shown: null };
  Object.assign(desktop, createDesktop({
    context: app.context, services: app.services, paths: { folder: recordsFolder }, appVersion: 'test', documents: null, restore: null,
    logger: { info() {}, warn() {}, error() {} },
    host: {
      pickSaveFile: async (options) => { asked.offered = options; return asked.file; },
      showFile: (file) => { asked.shown = file; },
    },
  }));
  return { app, asked, documents };
}

describe('saving a report (Q25)', () => {
  test('Excel goes where staff choose, and can be shown afterwards', async (t) => {
    const { app, asked, documents } = withDesktop(t);
    await app.refuses('app:showSavedFile', undefined, 'NOT_FOUND');
    asked.file = path.join(documents, 'december.xlsx');
    const saved = await app.call('reports:saveExcel', { key: 'cash-book', filters: { from: '2026-12-01', to: '2026-12-31' } });
    assert.deepEqual(saved, { fileName: 'december.xlsx' });
    assert.equal(asked.offered.fileName, 'cash-book_2026-12-01_to_2026-12-31.xlsx');
    assert.equal(readFileSync(asked.file).subarray(0, 2).toString(), 'PK');
    assert.deepEqual(readdirSync(documents), ['december.xlsx']);
    await app.call('app:showSavedFile');
    assert.equal(asked.shown, asked.file);
  });

  test('closing the window saves nothing, and a wrong filter is refused before it opens', async (t) => {
    const { app, asked, documents } = withDesktop(t);
    assert.equal(await app.call('reports:saveExcel', { key: 'cash-book' }), null);
    asked.offered = null;
    await app.refuses('reports:saveExcel', { key: 'cash-book', filters: { method: 'cash' } }, 'VALIDATION');
    assert.equal(asked.offered, null);
    assert.deepEqual(readdirSync(documents), []);
  });

  test('the page cannot say where a file goes', async (t) => {
    const { app } = withDesktop(t);
    await app.refuses('reports:saveExcel', { key: 'cash-book', filters: {}, file: 'C:\\Windows\\x.xlsx' }, 'VALIDATION');
  });
});

describe('writing the file', () => {
  test('replaces an older file only when the new one is complete', async (t) => {
    const { recordsFolder, documents } = folders(t);
    const file = path.join(documents, 'report.xlsx');
    writeFileSync(file, 'old');
    await assert.rejects(saveExport(file, { not: 'bytes' }, { recordsFolder }), { code: 'FILE_NOT_SAVED' });
    assert.equal(readFileSync(file, 'utf8'), 'old');
    assert.deepEqual(readdirSync(documents), ['report.xlsx']);
    await saveExport(file, Buffer.from('new'), { recordsFolder });
    assert.equal(readFileSync(file, 'utf8'), 'new');
  });

  test('explains a place that cannot be used, and never writes among the records', async (t) => {
    const { recordsFolder, documents } = folders(t);
    await assert.rejects(saveExport(path.join(documents, 'gone', 'a.pdf'), Buffer.from('x'), { recordsFolder }),
      (error) => error.code === 'FILE_NOT_SAVED' && /records are safe/.test(error.message));
    mkdirSync(path.join(documents, 'folder.pdf'));
    await assert.rejects(saveExport(path.join(documents, 'folder.pdf'), Buffer.from('x'), { recordsFolder }), { code: 'FILE_NOT_SAVED' });
    assert.deepEqual(readdirSync(documents), ['folder.pdf'], 'no temporary file is left behind');
    await assert.rejects(saveExport(path.join(recordsFolder, 'business.pdf'), Buffer.from('x'), { recordsFolder }), { code: 'VALIDATION' });
    assert.deepEqual(readdirSync(recordsFolder), []);
  });
});
