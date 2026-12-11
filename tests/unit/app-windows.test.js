import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, test } from 'node:test';
import { fitBounds, settleBounds } from '../../src/main/app/window-bounds.js';
import { createWindows, mayNavigate, mayRequest, secureContents, securePreferences, secureSession } from '../../src/main/app/windows.js';

const logger = { warn() {}, error() {} };

describe('window protections (S-02)', () => {
  test('are complete, and no caller can switch one off', async () => {
    const created = [];
    class BrowserWindow extends EventEmitter {
      constructor(options) { super(); created.push(options); }
      async loadURL() {}
    }
    const area = { x: 0, y: 0, width: 1920, height: 1040 };
    const screen = { getPrimaryDisplay: () => ({ workArea: area }), getAllDisplays: () => [{ workArea: area }] };
    const windows = createWindows({
      electron: { BrowserWindow, screen }, packaged: true, documents: { put: () => 'app://document/x' }, boundsFile: 'Z:\\none.json', title: 'Test', logger,
    });
    windows.openMain();
    await windows.openDocument('<p></p>', { webPreferences: { nodeIntegration: true, sandbox: false, devTools: true } });
    assert.equal(created.length, 2);
    for (const { webPreferences, show } of created) {
      assert.equal(show, false);
      assert.deepEqual({ ...webPreferences, preload: undefined }, {
        contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
        webSecurity: true, allowRunningInsecureContent: false, experimentalFeatures: false, webviewTag: false,
        navigateOnDragDrop: false, spellcheck: false, devTools: false, preload: undefined,
      });
    }
    assert.match(created[0].webPreferences.preload, /preload\.cjs$/);
    assert.equal(created[1].webPreferences.preload, undefined, 'a document has no bridge to the program');
    assert.equal(created[0].minWidth, 1024);
    assert.equal(created[0].minHeight, 560);
    assert.equal(created[0].backgroundColor, '#F8FAFC');
    assert.equal(securePreferences({ packaged: false }).devTools, true);
  });

  test('a load that the page replaced is no failure, and a failed document leaves no hidden window', async () => {
    const area = { x: 0, y: 0, width: 1920, height: 1040 };
    const screen = { getPrimaryDisplay: () => ({ workArea: area }), getAllDisplays: () => [{ workArea: area }] };
    let failure = null;
    let destroyed = 0;
    class BrowserWindow extends EventEmitter {
      async loadURL() { if (failure) throw Object.assign(new Error(failure), { code: failure }); }
      destroy() { destroyed += 1; }
    }
    const windows = createWindows({
      electron: { BrowserWindow, screen }, packaged: true, documents: { put: () => 'app://document/x' }, boundsFile: 'Z:\\none.json', title: 'Test', logger,
    });
    windows.openMain();
    failure = 'ERR_ABORTED';
    await windows.loadMain();
    failure = 'ERR_FAILED';
    await assert.rejects(windows.loadMain(), { code: 'ERR_FAILED' });
    await assert.rejects(windows.openDocument('<p></p>'), { code: 'ERR_FAILED' });
    assert.equal(destroyed, 1);
  });

  test('only the own page may be opened, and frames show only documents', () => {
    const allowed = [['app://ui/', true], ['app://ui/#/bookings', true], ['app://document/abc', false]];
    for (const [url, isMainFrame] of allowed) assert.ok(mayNavigate({ url, isMainFrame }), url);
    const refused = ['https://example.com/', 'file:///C:/Windows/win.ini', 'data:text/html,x', 'javascript:alert(1)', 'app://other/', 'app://ui.example.com/', 'app://ui@example.com/', 'http://ui/', 'about:blank', ''];
    for (const url of refused) {
      assert.equal(mayNavigate({ url, isMainFrame: true }), false, url);
      assert.equal(mayNavigate({ url, isMainFrame: false }), false, url);
    }
    assert.equal(mayNavigate({ url: 'app://document/abc', isMainFrame: true }), false);
    assert.equal(mayNavigate({ url: 'app://ui/', isMainFrame: false }), false);
  });

  test('requests to any other address are refused', () => {
    for (const url of ['app://ui/app.js', 'app://document/x', 'data:image/png;base64,AA', 'blob:app://ui/1']) {
      assert.ok(mayRequest(url, { packaged: true }), url);
    }
    for (const url of ['https://fonts.googleapis.com/css', 'http://localhost/', 'ws://localhost/', 'file:///C:/a', 'blob:https://example.com/1', 'devtools://devtools/x']) {
      assert.equal(mayRequest(url, { packaged: true }), false, url);
    }
  });

  test('navigation, new windows, webviews, permissions and downloads are denied', () => {
    const contents = new EventEmitter();
    contents.setWindowOpenHandler = (handler) => { contents.open = handler; };
    secureContents(contents, logger);
    const isPrevented = (emitter, name, event) => {
      let prevented = false;
      emitter.emit(name, { ...event, preventDefault: () => { prevented = true; } });
      return prevented;
    };
    assert.deepEqual(contents.open({ url: 'app://ui/' }), { action: 'deny' });
    for (const name of ['will-frame-navigate', 'will-redirect']) {
      assert.equal(isPrevented(contents, name, { url: 'https://example.com/', isMainFrame: true }), true, name);
      assert.equal(isPrevented(contents, name, { url: 'app://ui/', isMainFrame: true }), false, name);
    }
    assert.equal(isPrevented(contents, 'will-attach-webview', {}), true);

    const session = new EventEmitter();
    const set = {};
    for (const name of ['setPermissionRequestHandler', 'setPermissionCheckHandler', 'setDevicePermissionHandler', 'setSpellCheckerEnabled']) {
      session[name] = (value) => { set[name] = value; };
    }
    session.webRequest = { onBeforeRequest: (handler) => { set.request = handler; } };
    secureSession(session, { packaged: true, logger });
    set.setPermissionRequestHandler({}, 'media', (answer) => assert.equal(answer, false));
    assert.equal(set.setPermissionCheckHandler({}, 'geolocation'), false);
    assert.equal(set.setDevicePermissionHandler({}), false);
    assert.equal(set.setSpellCheckerEnabled, false);
    assert.equal(isPrevented(session, 'will-download', {}), true);
    set.request({ url: 'https://example.com/a.js' }, ({ cancel }) => assert.equal(cancel, true));
    set.request({ url: 'app://ui/a.js' }, ({ cancel }) => assert.equal(cancel, false));
  });
});

describe('window position', () => {
  const large = { x: 0, y: 0, width: 1920, height: 1040 };
  const office = { x: 0, y: 0, width: 1366, height: 728 };
  const second = { x: 1920, y: 0, width: 1920, height: 1040 };

  test('starts at the normal size, or fills a small screen', () => {
    assert.deepEqual(fitBounds(null, [large]), { x: 277, y: 110, width: 1366, height: 820, maximized: false });
    assert.deepEqual(fitBounds(null, [office]), { x: 0, y: 0, width: 1366, height: 728, maximized: true });
  });

  test('is remembered while the screen is still there', () => {
    const saved = { x: 2000, y: 50, width: 1200, height: 700, maximized: false };
    assert.deepEqual(fitBounds(saved, [large, second]), saved);
    assert.equal(fitBounds(saved, [large]).x, 277, 'the second screen is gone');
    assert.equal(fitBounds({ ...saved, maximized: true }, [large, second]).maximized, true);
  });

  test('does not grow from rounding at 125% scaling', () => {
    const opened = { x: 40, y: 30, width: 1100, height: 642 };
    assert.deepEqual(settleBounds(opened, { x: 40, y: 30, width: 1104, height: 647 }), opened);
    const moved = { x: 40, y: 30, width: 1300, height: 647 };
    assert.deepEqual(settleBounds(opened, moved), moved);
  });

  test('ignores damaged values and fits the screen', () => {
    for (const saved of [{}, [], 'text', { x: 'a', y: 0, width: 1, height: 1 }, { x: NaN, y: 0, width: 1200, height: 700 }]) {
      assert.equal(fitBounds(saved, [large]).width, 1366);
    }
    assert.deepEqual(fitBounds({ x: 10, y: 10, width: 9000, height: 9000 }, [large]), { x: 0, y: 0, width: 1920, height: 1040, maximized: false });
    assert.deepEqual(fitBounds({ x: 1600, y: 10, width: 300, height: 200 }, [large]), { x: 896, y: 10, width: 1024, height: 560, maximized: false });
  });
});
