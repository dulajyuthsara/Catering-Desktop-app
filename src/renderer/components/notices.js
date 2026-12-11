/**
 * One message above a page, and saving a file with it.
 *
 *   const notices = noticeSlot();                       // put notices.el at the top of the page
 *   await saveFile(() => api.reports.saveExcel(report), notices);
 *
 * A refusal stays until the next action, because a toast can be missed (UI document section 8).
 */
import { api, messageOf } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { banner, focusBanner } from './banner.js';
import { toast } from './toast.js';

export function noticeSlot() {
  const el = h('div', { class: 'notice-slot' });
  const show = (tone, title, text, action) => {
    const element = banner({ tone, title, text, action, dismissible: true });
    el.replaceChildren(element);
    focusBanner(element);
  };
  return { el, show, clear: () => el.replaceChildren(), refused: (error, title = 'Not done.') => show('danger', title, messageOf(error)) };
}

/** `run` asks where to save and gives { fileName }, or null when the Windows window was closed, which is not a problem. */
export async function saveFile(run, notices, problem = 'Could not save the file.') {
  notices.clear();
  try {
    const saved = await run();
    if (saved === null) return;
    toast(`Saved ${saved.fileName}.`, {
      action: { label: 'Show in folder', onClick: () => api.app.showSavedFile().catch((error) => notices.refused(error, 'Could not open the folder.')) },
    });
  } catch (error) {
    notices.refused(error, problem);
  }
}
