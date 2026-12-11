import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fitBounds, MIN_SIZE, readBounds, settleBounds, writeBounds } from './window-bounds.js';
import { isDocumentUrl, isInterfaceUrl, START_URL } from './protocol.js';

const PRELOAD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'preload', 'preload.cjs');
const BACKGROUND = '#F8FAFC';

/** The same protections for every window, including hidden ones for printing (S-02). */
export function securePreferences({ packaged, preload }) {
  return {
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    experimentalFeatures: false,
    webviewTag: false,
    navigateOnDragDrop: false,
    spellcheck: false, // would download dictionaries from the internet (S-01)
    devTools: !packaged,
    ...(preload ? { preload } : {}),
  };
}

/** The interface may reload itself, and its frames may show documents. Nothing else. */
export function mayNavigate({ url, isMainFrame }) {
  return isMainFrame ? isInterfaceUrl(url) : isDocumentUrl(url);
}

export function mayRequest(url, { packaged }) {
  return isInterfaceUrl(url) || isDocumentUrl(url)
    || url.startsWith('data:') || url.startsWith('blob:app://ui/')
    || (!packaged && url.startsWith('devtools://'));
}

/** Applied to everything that can show a page, however it was created. */
export function secureContents(contents, logger) {
  const refuse = (event) => {
    if (mayNavigate(event)) return;
    event.preventDefault();
    logger.warn('Refused to open another page');
  };
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-frame-navigate', refuse);
  contents.on('will-redirect', refuse);
  contents.on('will-attach-webview', (event) => event.preventDefault());
}

export function secureSession(session, { packaged, logger }) {
  session.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
  session.setPermissionCheckHandler(() => false);
  session.setDevicePermissionHandler(() => false);
  session.setSpellCheckerEnabled(false);
  session.on('will-download', (event) => event.preventDefault());
  session.webRequest.onBeforeRequest((details, answer) => {
    const allowed = mayRequest(details.url, { packaged });
    if (!allowed) logger.warn('Refused a request to another address');
    answer({ cancel: !allowed });
  });
}

/**
 * The only place that creates windows.
 *
 * @param {{ BrowserWindow: any, screen: any }} electron passed in, so this file can be tested
 */
export function createWindows({ electron: { BrowserWindow, screen }, packaged, documents, boundsFile, title, logger }) {
  let main = null;

  const create = (options, preload = null) => new BrowserWindow({
    show: false, backgroundColor: BACKGROUND, autoHideMenuBar: true, title, ...options,
    webPreferences: securePreferences({ packaged, preload }),
  });

  function rememberBounds(openedWith) {
    try {
      writeBounds(boundsFile, { ...settleBounds(openedWith, main.getNormalBounds()), maximized: main.isMaximized() });
    } catch (error) {
      logger.warn('The window position was not stored', { code: error.code });
    }
  }

  return {
    get main() {
      return main;
    },

    /** Shown when the page is ready, so staff never see an empty white window. */
    openMain({ visible = true } = {}) {
      const workAreas = [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map((display) => display.workArea);
      const { maximized, ...bounds } = fitBounds(readBounds(boundsFile), workAreas);
      main = create({ ...bounds, minWidth: MIN_SIZE.width, minHeight: MIN_SIZE.height }, PRELOAD);
      if (visible) {
        main.once('ready-to-show', () => {
          if (maximized) main.maximize();
          main.show();
        });
        main.on('close', () => rememberBounds(bounds));
      }
      main.on('page-title-updated', (event) => event.preventDefault());
      main.on('closed', () => { main = null; });
      return main;
    },

    /**
     * Not `reload()`: after a restore the route of the old data may not exist any more.
     * "Aborted" means that the page itself started to load again in the same moment, which is no failure.
     */
    async loadMain() {
      try {
        await main.loadURL(START_URL);
      } catch (error) {
        if (error.code !== 'ERR_ABORTED') throw error;
      }
    },

    focusMain() {
      if (!main) return;
      if (main.isMinimized()) main.restore();
      main.show();
      main.focus();
    },

    /** A window without any bridge to the program. For printing and for short messages. */
    async openDocument(html, options = {}) {
      const window = create({ ...options });
      try {
        await window.loadURL(documents.put(html));
      } catch (error) {
        window.destroy();
        throw error;
      }
      return window;
    },
  };
}
