/**
 * Showing, printing and saving one document (invoice, invoice preview, dispatch note).
 * Used by the invoice pages and by the send-out page. The page names a record; the main process makes the document (S-02).
 * A document is never reported as printed unless the main process said so.
 */
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { noticeSlot, saveFile } from '../../components/notices.js';
import { errorState, skeleton } from '../../components/states.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';

/** Prints through the main process. Says "sent" only when it was. */
export { noticeSlot };

export async function printDocument(source, notices) {
  notices.clear();
  try {
    const { printed } = await api.documents.print(source);
    if (printed) toast('Sent to the printer.');
    else notices.show('info', 'Nothing was printed.', 'The print window was closed, or the printer did not take it. Nothing else was changed.');
  } catch (error) {
    notices.refused(error, 'Could not print.');
  }
}

export const savePdf = (source, notices) => saveFile(() => api.documents.savePdf(source), notices, 'Could not save the PDF.');

export const printButton = (source, notices) => button({ label: 'Print', icon: 'printer', onClick: () => printDocument(source, notices) });
export const pdfButton = (source, notices) => button({ label: 'Save as PDF', icon: 'file-down', onClick: () => savePdf(source, notices) });

/**
 * The document in a frame. `load()` draws it again (after a reload of the preview).
 * Returns the host element and a function that reloads it. A document that cannot be made says why and keeps the page usable.
 */
export function documentFrame(source, { label, onFailed }) {
  const host = h('div', { class: 'doc-canvas' });
  async function load() {
    host.replaceChildren(skeleton({ rows: 6, label: `Loading the ${label}` }));
    try {
      const { url, title } = await api.documents.preview(source);
      host.replaceChildren(h('iframe', { class: 'doc-frame', src: url, title }));
    } catch (error) {
      onFailed?.(error);
      host.replaceChildren(errorState({ title: `Could not show the ${label}`, message: `${messageOf(error)} Nothing was changed.`, details: detailsOf(error), onRetry: load }));
    }
  }
  return { host, load };
}

/** Shows one document with Print and Save as PDF. Nothing is printed until staff choose it. */
function openDocumentDialog(source, { title, label }) {
  const notices = noticeSlot();
  const frame = documentFrame(source, { label });
  const dialog = openDialog({
    title, size: 'lg', body: [notices.el, h('div', { class: 'doc-in-dialog' }, frame.host)],
    footer: [
      button({ label: 'Close', onClick: () => dialog.requestClose() }),
      button({ label: 'Save as PDF', icon: 'file-down', onClick: () => savePdf(source, notices) }),
      button({ label: 'Print', icon: 'printer', variant: 'primary', onClick: () => printDocument(source, notices) }),
    ],
  });
  frame.load();
  return dialog;
}

/** The dispatch note of one trip. */
export const openNoteDialog = (tripId, ref) => openDocumentDialog({ kind: 'dispatch_note', tripId }, { title: `Dispatch note for ${ref}`, label: 'dispatch note' });

/** PC-29: a quotation for a draft or confirmed booking. It has no number and records nothing. */
export const openQuotationDialog = (bookingId, ref) => openDocumentDialog({ kind: 'quotation', bookingId }, { title: `Quotation for ${ref}`, label: 'quotation' });
