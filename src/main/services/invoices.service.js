import { createHash } from 'node:crypto';
import { formatMoney } from '../../shared/money.js';
import { AppError, invalidState, notFound } from '../domain/errors.js';
import { buildSnapshot } from '../domain/invoice-snapshot.js';
import { createInvoiceRepository } from '../repositories/invoices.repo.js';

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/**
 * Invoices (Q8, Q14 to Q17, ADR 0007). A number is given once, at issue, in the same
 * transaction that stores everything printed. Afterwards an invoice can be voided,
 * replaced or supplemented, and never edited (F-03, F-04). None of this is income (F-09).
 */
export function createInvoiceService(context, services) {
  const invoices = createInvoiceRepository(context);

  function requireInvoice(id) {
    const invoice = invoices.find(id);
    if (!invoice) throw notFound('This invoice');
    return invoice;
  }

  /** Q16, PC-11: the client wants these on every bill, and nothing is invented. Only the logo may come later. */
  function missingDetails() {
    const { name, address, phone, terms } = services.settings.section('business');
    return [[name, 'business name'], [address, 'address'], [phone, 'phone number'], [terms, 'invoice terms']]
      .filter(([value]) => value === '').map(([, label]) => label);
  }

  function assemble(bookingId, kind, related = null) {
    const booking = services.bookings.require(bookingId);
    const { rentals, menus, extras, sets } = services.bookings.lines(bookingId);
    const snapshot = buildSnapshot({
      kind, booking, related,
      lines: { menus, extras, sets, rentals: rentals.filter((line) => line.quantity > 0) },
      adjustments: services.payments.adjustmentsOf(bookingId),
      payments: services.payments.entriesOf(bookingId),
      business: services.settings.section('business'),
      currencySymbol: services.settings.section('preferences').currencySymbol,
    });
    return { booking, snapshot, fingerprint: sha256(JSON.stringify(snapshot)) };
  }

  function checkBillable({ booking, snapshot }) {
    if (booking.status === 'draft') throw invalidState(`${booking.ref} is a draft. Confirm the booking before making an invoice.`);
    if (snapshot.lines.length === 0) throw invalidState(`There is nothing to charge for ${booking.ref}.`);
    if (snapshot.totalCents < 0) {
      throw invalidState('The credits are larger than the new charges. Revise the first invoice instead of adding one.');
    }
  }

  function issue({ booking, snapshot, fingerprint }, { kind, relatedInvoiceId, expected, reason = '' }) {
    checkBillable({ booking, snapshot });
    const missing = missingDetails();
    if (missing.length > 0) {
      throw new AppError('BUSINESS_DETAILS_MISSING',
        `The invoice was not issued. Add the ${new Intl.ListFormat('en-GB').format(missing)} in Settings first.`, { missing });
    }
    if (fingerprint !== expected) {
      throw new AppError('PREVIEW_OUTDATED', 'The booking changed after this preview was opened. Nothing was issued. Check the new preview.');
    }
    const operator = context.requireOperator();
    const { sequence, text: number } = context.nextNumber('invoice');
    const snapshotJson = JSON.stringify({ number, issueDate: context.today(), ...snapshot });
    const id = invoices.insert({
      sequence, number, bookingId: booking.id, kind, relatedInvoiceId, bookingRevision: booking.revision, issueDate: context.today(),
      totalCents: snapshot.totalCents, snapshotJson, snapshotSha256: sha256(snapshotJson), templateVersion: snapshot.templateVersion,
      operator, now: context.timestamp(),
    }, snapshot.lines);
    context.audit({
      action: 'invoice.issued', entityType: 'booking', entityId: booking.id, entityRef: booking.ref, reason,
      summary: `Issued ${number} for ${formatMoney(snapshot.totalCents, snapshot.currencySymbol)}${snapshot.related ? `, after ${snapshot.related.number}` : ''}`,
      after: { number, kind, totalCents: snapshot.totalCents },
    });
    return { id, number, bookingId: booking.id };
  }

  function voidInvoice(invoice, reason) {
    invoices.insertVoid({ invoiceId: invoice.id, reason, operator: context.requireOperator(), now: context.timestamp() });
    context.audit({
      action: 'invoice.voided', entityType: 'booking', entityId: invoice.bookingId,
      entityRef: services.bookings.require(invoice.bookingId).ref, reason, summary: `Voided ${invoice.number}`, after: { number: invoice.number },
    });
  }

  const activeOf = (bookingId) => invoices.listOf(bookingId).filter((invoice) => !invoice.isVoid);

  /** The first invoice and everything added to it are replaced together. */
  function requireRevisable(invoice) {
    if (invoice.isVoid) throw invalidState(`${invoice.number} is already void.`);
    if (invoice.kind !== 'standard') throw invalidState(`Revise ${invoice.relatedNumber}. ${invoice.number} only adds to it.`);
  }

  const reference = ({ number, issueDate, totalCents }, relation) => ({ number, issueDate, totalCents, relation });

  const service = {
    list: (filter) => context.read(() => invoices.list(filter)),
    listOf: (bookingId) => invoices.listOf(bookingId),
    counts: () => context.read(() => ({ ...invoices.bookingCounts(), ...invoices.counts() })),

    /** The stored invoice, and what was paid since. */
    get: (id) => context.read(() => {
      const invoice = requireInvoice(id);
      const { snapshotJson, snapshotSha256 } = invoices.snapshot(id);
      const booking = services.bookings.require(invoice.bookingId);
      return {
        ...invoice,
        isIntact: sha256(snapshotJson) === snapshotSha256,
        snapshot: JSON.parse(snapshotJson),
        bookingRef: booking.ref,
        invoiceStatus: booking.invoiceStatus,
        outstandingCents: booking.outstandingCents,
        receivedCents: booking.receivedCents,
        newCharges: invoice.isVoid ? [] : services.payments.adjustmentsOf(invoice.bookingId).filter((entry) => entry.invoiceNumber === null),
      };
    }),

    /**
     * PC-29: a quotation for a draft or confirmed booking. Like a preview it has no number and
     * changes nothing, but it is not an invoice: it shows only the price agreed so far.
     */
    quotation({ bookingId }) {
      return context.read(() => {
        const booking = services.bookings.require(bookingId);
        if (booking.status !== 'draft' && booking.status !== 'confirmed') {
          throw invalidState(`${booking.ref} is ${booking.status}. A quotation is for a draft or confirmed booking.`);
        }
        const missing = missingDetails();
        if (missing.length > 0) {
          throw new AppError('BUSINESS_DETAILS_MISSING',
            `The quotation was not made. Add the ${new Intl.ListFormat('en-GB').format(missing)} in Settings first.`, { missing });
        }
        const { snapshot } = assemble(bookingId, 'quotation');
        if (snapshot.lines.length === 0) throw invalidState(`There is nothing to quote for ${booking.ref} yet. Add food or equipment first.`);
        return { snapshot, bookingRef: booking.ref, date: context.today() };
      });
    },

    /** What would be printed now. It has no number, and opening it changes nothing. */
    preview({ bookingId, replacesId = null, supplementsId = null }) {
      return context.read(() => {
        const invoice = replacesId || supplementsId ? requireInvoice(replacesId ?? supplementsId) : null;
        if (invoice && invoice.bookingId !== bookingId) throw notFound('This invoice');
        const kind = supplementsId ? 'supplementary' : 'standard';
        const relation = supplementsId ? 'supplements' : 'replaces';
        const result = assemble(bookingId, kind, invoice && reference(invoice, relation));
        checkBillable(result);
        return {
          snapshot: result.snapshot, fingerprint: result.fingerprint, bookingId, bookingRef: result.booking.ref, missingDetails: missingDetails(),
        };
      });
    },

    issue(input) {
      return context.once('invoices.issue', input, () => {
        const active = activeOf(input.bookingId);
        if (active.length > 0) throw invalidState(`${active[0].number} already covers this booking. Revise it, or add a supplementary invoice.`);
        return issue(assemble(input.bookingId, 'standard'), { kind: 'standard', relatedInvoiceId: null, expected: input.fingerprint });
      });
    },

    void(input) {
      return context.write(() => {
        const invoice = requireInvoice(input.invoiceId);
        if (invoice.isVoid) throw invalidState(`${invoice.number} is already void.`);
        // An addition without its first invoice would refer to nothing valid.
        const additions = invoice.kind === 'standard' ? activeOf(invoice.bookingId).filter((other) => other.id !== invoice.id) : [];
        if (additions.length > 0) {
          throw invalidState(`${additions.map((other) => other.number).join(', ')} adds to ${invoice.number}. Void that first, or revise ${invoice.number}.`);
        }
        voidInvoice(invoice, input.reason);
        return { id: invoice.id, number: invoice.number, bookingId: invoice.bookingId };
      });
    },

    /** Voids the old invoice, with its additions, and issues the new one, or does neither. */
    revise(input) {
      return context.once('invoices.revise', input, () => {
        const invoice = requireInvoice(input.invoiceId);
        requireRevisable(invoice);
        const draft = assemble(invoice.bookingId, 'standard', reference(invoice, 'replaces'));
        for (const active of activeOf(invoice.bookingId)) voidInvoice(active, input.reason);
        return issue(draft, { kind: 'standard', relatedInvoiceId: invoice.id, expected: input.fingerprint, reason: input.reason });
      });
    },

    /** PC-24: charges found after the first invoice get their own number and refer to it. */
    supplement(input) {
      return context.once('invoices.supplement', input, () => {
        const invoice = requireInvoice(input.invoiceId);
        requireRevisable(invoice);
        const draft = assemble(invoice.bookingId, 'supplementary', reference(invoice, 'supplements'));
        if (draft.snapshot.lines.length === 0) throw invalidState(`There are no new charges since ${invoice.number}.`);
        if (draft.booking.revision !== invoice.bookingRevision || draft.booking.status === 'cancelled') {
          throw invalidState(`The booking itself changed after ${invoice.number}. Revise the invoice instead.`);
        }
        return issue(draft, { kind: 'supplementary', relatedInvoiceId: invoice.id, expected: input.fingerprint });
      });
    },
  };
  return service;
}
