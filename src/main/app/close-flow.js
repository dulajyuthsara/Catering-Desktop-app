/**
 * Closing the window in the right order: ask the page about unsaved work, finish the backup,
 * close the records, and only then let the window go.
 *
 * @param {{ askPage: () => void, finish: () => Promise<void>, end: () => void }} steps
 */
export function createCloseFlow({ askPage, finish, end }) {
  let unsaved = false;
  let asked = false;
  let closing = false;
  let done = false;

  async function close() {
    if (closing) return;
    closing = true;
    try {
      await finish();
    } finally {
      done = true;
      end();
    }
  }

  return {
    setUnsaved(value) { unsaved = value; },

    /** The close button, Alt+F4 or an installer. Returns true when the window may go now. */
    requested() {
      if (done) return true;
      if (closing) return false;
      if (unsaved) {
        asked = true;
        askPage();
      } else close();
      return false;
    },

    /** The page's answer. Without a question it means nothing, so it cannot close the program. */
    allowClose() {
      if (asked) close();
    },

    close,
  };
}
