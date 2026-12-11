import { isInterfaceUrl } from './protocol.js';

/**
 * True only for the top frame of the program's own window, showing the program's own page.
 * A document in a frame, another window or a page from elsewhere gets nothing (S-02).
 */
export function isOwnPage({ sender, senderFrame }, contents) {
  if (!contents || contents.isDestroyed() || sender !== contents) return false;
  // Null when the frame has already navigated away or closed.
  if (!senderFrame || senderFrame.parent !== null) return false;
  return isInterfaceUrl(senderFrame.url);
}

/**
 * Connects the fixed channel names to the registry. It adds the sender check and nothing
 * else: validation, sign-in and error texts are the same code that the tests call.
 */
export function createIpcBridge({ ipcMain, getContents, call, logger }) {
  const connected = new Set();

  async function answer(event, channel, payload) {
    if (!isOwnPage(event, getContents())) {
      logger.warn('Refused a call from an unknown page', { channel });
      return { ok: false, error: { code: 'NOT_ALLOWED', message: 'This page may not use the program. Nothing was changed.', details: null } };
    }
    return call(channel, payload);
  }

  return {
    /** Normal work and recovery have different operations, so this is called after each change. */
    connect(channels) {
      for (const channel of channels) {
        if (connected.has(channel)) continue;
        connected.add(channel);
        ipcMain.handle(channel, (event, payload) => answer(event, channel, payload));
      }
    },
  };
}
