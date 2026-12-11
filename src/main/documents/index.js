import { AppError } from '../domain/errors.js';
import { dispatchNoteHtml, dispatchNoteView } from './dispatch-note.js';
import { addsUp, invoiceHtml, invoiceView, quotationView } from './invoice-v1.js';
import { reportHtml, reportView } from './report.js';

/** An invoice keeps the layout it was issued with (F-04). A new layout gets a new number here. */
const INVOICE_LAYOUTS = { 1: (invoice, since) => invoiceHtml(invoiceView(invoice, since)) };

/** About 200 pages. More than that is for Excel, and would keep the program busy for a long time. */
const MAX_REPORT_ROWS = 5_000;

/** The number comes from settings and may contain a slash, which Windows refuses in a name. */
const fileNameOf = (text) => `${text.replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`;

/**
 * Turns a source into one complete HTML document. Preview, print and PDF all use it unchanged.
 * Reading a document never writes anything, and never gives out a number.
 */
export function createDocuments({ context, services }) {
  function layOut(invoice, name, since = null) {
    const layout = INVOICE_LAYOUTS[invoice.snapshot.templateVersion];
    if (!layout) {
      throw new AppError('DOCUMENT_TOO_NEW', `${name} was made by a newer version of this program. Install that version to print it.`);
    }
    if (!addsUp(invoice.snapshot)) {
      throw new AppError('DOCUMENT_DAMAGED', `The figures of ${name} do not add up, so it was not shown or printed. Nothing was changed. Contact TriVista Labs.`);
    }
    return layout(invoice, since);
  }

  /**
   * The booking today, if money moved after issue. References are compared and not sums: a
   * returned cheque and a new payment of the same amount are still news for the customer.
   */
  function movedSince({ bookingId, snapshot, receivedCents, outstandingCents }) {
    const payments = services.payments.entriesOf(bookingId).filter((entry) => entry.reversesId === null && entry.reversedById === null);
    const listed = (entries) => entries.map((entry) => entry.ref).join();
    if (listed(payments) === listed(snapshot.payments)) return null;
    const { billableCents } = services.bookings.require(bookingId);
    return { date: context.today(), payments, receivedCents, balanceCents: outstandingCents, bookingChargesCents: billableCents };
  }

  const makers = {
    invoice({ id }) {
      const invoice = services.invoices.get(id);
      if (!invoice.isIntact) {
        throw new AppError('DOCUMENT_DAMAGED',
          `The stored copy of ${invoice.number} is damaged, so it was not shown or printed. Nothing was changed. Restore a backup, or contact TriVista Labs.`);
      }
      // A void invoice is history. Nobody pays it, so it gets no statement.
      const since = invoice.isVoid ? null : movedSince(invoice);
      return { title: invoice.number, fileName: fileNameOf(invoice.number), html: layOut(invoice, invoice.number, since) };
    },

    invoice_preview({ kind: _kind, ...input }) {
      const { snapshot, bookingRef } = services.invoices.preview(input);
      return { title: `Preview for ${bookingRef}`, fileName: fileNameOf(`Preview-${bookingRef}`), html: layOut({ snapshot }, `The preview for ${bookingRef}`) };
    },

    /** PC-29: never stored, so it always uses the current layout. */
    quotation({ bookingId }) {
      const { snapshot, bookingRef, date } = services.invoices.quotation({ bookingId });
      if (!addsUp(snapshot)) {
        throw new AppError('DOCUMENT_DAMAGED', `The figures of the quotation for ${bookingRef} do not add up, so it was not shown or printed. Nothing was changed. Contact TriVista Labs.`);
      }
      return { title: `Quotation ${bookingRef}`, fileName: fileNameOf(`Quotation-${bookingRef}`), html: invoiceHtml(quotationView(snapshot, date)) };
    },

    dispatch_note({ tripId }) {
      const note = services.rentals.dispatchNote(tripId);
      return { title: `Dispatch note ${note.trip.ref}`, fileName: fileNameOf(note.trip.ref), html: dispatchNoteHtml(dispatchNoteView(note)) };
    },

    report({ key, filters }) {
      const report = services.reports.run({ key, filters });
      if (report.rowCount > MAX_REPORT_ROWS) {
        throw new AppError('REPORT_TOO_LONG', `This report has ${report.rowCount.toLocaleString('en-US')} rows, which is too many for paper. Choose a shorter period, or export it to Excel.`);
      }
      const view = reportView(report);
      return { title: report.title, fileName: services.reports.fileName(report, 'pdf'), landscape: view.landscape, html: reportHtml(view) };
    },
  };

  return {
    /** @returns {{title: string, fileName: string, html: string, landscape?: boolean}} every figure read at one moment */
    make: (source) => context.read(() => makers[source.kind](source)),
  };
}
