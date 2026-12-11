import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createPrinting } from '../../src/main/app/printing.js';

const PRINTERS = [{ name: 'Office' }, { name: 'Store' }];
const job = (details = {}) => ({ html: '<p>INV-0007</p>', landscape: false, printerName: '', printers: PRINTERS, ...details });

/** Stand-in windows. Each test says how loading, checking and printing behave. */
function setUp({ openFails, loadURL = async () => {}, found = { fontsFailed: 0, picturesFailed: 0 }, printToPDF, print } = {}) {
  const seen = { opened: 0, destroyed: 0, html: null, options: null, log: [] };
  const log = (message, data) => seen.log.push([message, data]);
  const windows = {
    main: { id: 'main' },
    async openDocument(_html, options) {
      if (openFails) throw new Error('no window');
      seen.opened += 1;
      seen.parent = options.parent;
      return {
        loadURL,
        destroy: () => { seen.destroyed += 1; },
        webContents: {
          executeJavaScriptInIsolatedWorld: async () => found,
          printToPDF: async (options_) => { seen.options = options_; return printToPDF ? printToPDF() : Buffer.from('%PDF'); },
          print: (options_, answer) => { seen.options = options_; print(answer, seen); },
        },
      };
    },
  };
  const printing = createPrinting({
    windows, documents: { put: (html) => { seen.html = html; return 'app://document/x'; } }, logger: { warn: log, error: log }, limitMs: 30,
  });
  return { printing, seen };
}

const closed = (seen) => assert.deepEqual([seen.opened, seen.destroyed], [1, 1], 'the hidden window is always closed');

describe('PDF', () => {
  test('uses the document unchanged, A4 and its own page rules', async () => {
    const { printing, seen } = setUp();
    assert.equal((await printing.makePdf({ html: '<p>1</p>', landscape: true })).toString(), '%PDF');
    assert.equal(seen.html, '<p>1</p>');
    assert.deepEqual(seen.options, { pageSize: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true });
    closed(seen);
  });

  test('every failure closes the window, says that nothing is lost, and logs no content', async () => {
    const failures = {
      'loading fails': { loadURL: async () => { throw new Error('crashed'); } },
      'loading never ends': { loadURL: () => new Promise(() => {}) },
      'a font is missing': { found: { fontsFailed: 1, picturesFailed: 0 } },
      'rendering fails': { printToPDF: () => { throw new Error('failed'); } },
      'rendering never ends': { printToPDF: () => new Promise(() => {}) },
    };
    for (const [name, behaviour] of Object.entries(failures)) {
      const { printing, seen } = setUp(behaviour);
      await assert.rejects(printing.makePdf(job()), (error) => error.code === 'DOCUMENT_FAILED' && /stays issued and can be printed again/.test(error.message), name);
      closed(seen);
      assert.equal(seen.log.length, 1, name);
      assert.doesNotMatch(JSON.stringify(seen.log), /INV-0007/);
    }
    const { printing } = setUp({ openFails: true });
    await assert.rejects(printing.makePdf(job()), { code: 'DOCUMENT_FAILED' });
  });

  test('a damaged logo does not stop a bill', async () => {
    const { printing, seen } = setUp({ found: { fontsFailed: 0, picturesFailed: 1 } });
    assert.ok(await printing.makePdf(job()));
    assert.equal(seen.log.length, 1);
    closed(seen);
  });
});

describe('print', () => {
  test('opens the Windows print window with the preferred printer, if it still exists', async () => {
    for (const [printerName, deviceName] of [['Store', 'Store'], ['Sold', undefined], ['', undefined]]) {
      const { printing, seen } = setUp({ print: (answer) => answer(true, '') });
      assert.equal(await printing.print(job({ printerName })), true);
      assert.deepEqual([seen.options.silent, seen.options.pageSize, seen.options.deviceName, seen.parent.id], [false, 'A4', deviceName, 'main']);
      closed(seen);
    }
  });

  test('closing it is not an error, and staff may take longer than the time limit', async () => {
    const { printing, seen } = setUp({ print: (answer, { destroyed }) => setTimeout(() => {
      assert.equal(destroyed, 0);
      answer(false, 'Print job canceled');
    }, 80) });
    const first = printing.print(job());
    await assert.rejects(printing.print(job()), { code: 'BUSY' });
    assert.equal(await first, false);
    closed(seen);
  });

  test('a failed job is explained, and the next one works', async () => {
    const answers = [[false, 'Print job failed'], [true, '']];
    const { printing, seen } = setUp({ print: (answer) => answer(...answers.shift()) });
    await assert.rejects(printing.print(job()), { code: 'DOCUMENT_FAILED' });
    assert.equal(seen.destroyed, 1);
    assert.equal(await printing.print(job()), true);
  });

  test('a computer without a printer gets advice and no window', async () => {
    const { printing, seen } = setUp();
    await assert.rejects(printing.print(job({ printers: [] })), (error) => error.code === 'NO_PRINTER' && /PDF/.test(error.message));
    assert.equal(seen.opened, 0);
  });
});
