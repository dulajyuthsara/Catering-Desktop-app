import { AppError } from '../domain/errors.js';

/** Long enough for the longest report on a slow computer. */
const LIMIT_MS = 60_000;
/** Scripts of the program run here, apart from the document, whose own policy allows none. */
const WORLD = 1001;
const EMPTY = '<!doctype html><title></title>';

const SAFE = 'Your records are safe. An issued invoice stays issued and can be printed again.';

/**
 * Loads every font and looks at the pictures, which the load event already waited for. A hidden
 * window draws nothing, so `image.decode()` could wait for ever and is not used.
 */
const CHECK = `(async () => {
  const faces = await Promise.allSettled([...document.fonts].map((face) => face.load()));
  await document.fonts.ready;
  return {
    fontsFailed: faces.filter((face) => face.status === 'rejected').length,
    picturesFailed: [...document.images].filter((image) => !image.complete || image.naturalWidth === 0).length,
  };
})()`;

function within(limitMs, work) {
  let timer;
  const limit = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('The document took too long'), { code: 'TIME_LIMIT' })), limitMs);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** Turns a finished document into paper or a PDF, in a hidden window that is always closed again. */
export function createPrinting({ windows, documents, logger, limitMs = LIMIT_MS }) {
  let isPrinting = false;

  /** Staff get one plain answer. The log gets the code, and never the document. */
  function failed(error, what) {
    if (error instanceof AppError) return error;
    logger.error('A document was not made', { code: error.code, reason: error.message });
    return new AppError('DOCUMENT_FAILED', `The document could not be ${what}. ${SAFE} Try again.`);
  }

  async function load(window, html) {
    await window.loadURL(documents.put(html));
    const { fontsFailed, picturesFailed } = await window.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code: CHECK }]);
    // Without its font, a Sinhala name could be printed as boxes.
    if (fontsFailed > 0) throw Object.assign(new Error('A font could not be loaded'), { code: 'FONT_MISSING' });
    // The business name is always printed as text. A damaged logo must not stop a bill, now or years later.
    if (picturesFailed > 0) logger.warn('The logo could not be shown on a document');
  }

  async function withDocument(html, what, work) {
    let window = null;
    try {
      // Opened empty first. So this function holds the window and can close it, even if the document never finishes loading.
      window = await windows.openDocument(EMPTY, windows.main ? { parent: windows.main } : {});
      await within(limitMs, load(window, html));
      return await work(window.webContents);
    } catch (error) {
      throw failed(error, what);
    } finally {
      window?.destroy();
    }
  }

  return {
    /** The page size, margins and page numbers come from the document, as they do for the printer. */
    makePdf: ({ html, landscape }) => withDocument(html, 'saved', (contents) => within(limitMs, contents.printToPDF({
      pageSize: 'A4', landscape, printBackground: true, preferCSSPageSize: true,
    }))),

    /**
     * Opens the Windows print window and waits as long as staff need. True when the document was
     * handed to Windows, false when staff closed the window.
     */
    async print({ html, landscape, printerName, printers }) {
      if (printers.length === 0) {
        throw new AppError('NO_PRINTER', `Windows has no printer. Connect one, or save the document as PDF. ${SAFE}`);
      }
      if (isPrinting) throw new AppError('BUSY', 'The print window is already open. Finish there first, or close it.');
      isPrinting = true;
      try {
        return await withDocument(html, 'printed', (contents) => new Promise((resolve, reject) => {
          const options = { silent: false, printBackground: true, pageSize: 'A4', landscape };
          // A printer that was removed is left out. The print window of Windows 11 ignores this name and
          // opens on the default printer (seen with Electron 45.6), so it is a wish and not a promise.
          if (printers.some((printer) => printer.name === printerName)) options.deviceName = printerName;
          contents.print(options, (success, reason) => {
            if (success) resolve(true);
            else if (/cancel/i.test(reason)) resolve(false);
            else reject(Object.assign(new Error(reason), { code: 'PRINT_FAILED' }));
          });
        }));
      } finally {
        isPrinting = false;
      }
    },
  };
}
