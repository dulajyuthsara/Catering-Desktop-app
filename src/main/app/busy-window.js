const DELAY_MS = 400;

const page = (title, text) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>
  body { margin: 0; height: 100vh; display: grid; place-content: center; gap: 8px; text-align: center;
         font: 14px/1.5 "Segoe UI", sans-serif; color: #475569; background: #F8FAFC; cursor: default; }
  h1 { margin: 0; font-size: 18px; font-weight: 600; color: #0F172A; }
  p { margin: 0; }
</style></head><body><h1>${title}</h1><p>${text}</p></body></html>`;

/**
 * Shows a short message while work runs that staff must not interrupt. Quick work shows
 * nothing. The texts are constants of the program, never stored data.
 */
export async function whileBusy({ windows, title, text, logger }, work) {
  let finished = false;
  let window = null;
  const timer = setTimeout(async () => {
    try {
      const opened = await windows.openDocument(page(title, text), {
        width: 420, height: 160, resizable: false, minimizable: false, maximizable: false, closable: false,
        frame: false, alwaysOnTop: true, ...(windows.main ? { parent: windows.main, modal: true } : {}),
      });
      if (finished) opened.destroy();
      else {
        window = opened;
        window.show();
      }
    } catch (error) {
      logger.warn('The waiting message could not be shown', { code: error.code });
    }
  }, DELAY_MS);
  try {
    return await work();
  } finally {
    finished = true;
    clearTimeout(timer);
    window?.destroy();
  }
}
