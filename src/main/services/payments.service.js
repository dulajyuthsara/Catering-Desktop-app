import { PAYMENT_METHODS } from '../../shared/constants.js';
import { formatMoney, multiplyCents } from '../../shared/money.js';
import { displayName } from '../../shared/text.js';
import { bookingActions } from '../domain/booking-status.js';
import { AppError, invalidState, notFound, validationError } from '../domain/errors.js';
import { createPaymentRepository } from '../repositories/payments.repo.js';

/**
 * Money received and returned, and charges and credits beside the agreed price.
 *
 * A refund is not a credit. A refund is money handed back. A credit only lowers what is
 * owed. Posted entries are never edited: a mistake gets one linked reversal (F-06).
 */
export function createPaymentService(context, services) {
  const payments = createPaymentRepository(context);

  const money = (cents) => formatMoney(cents, services.settings.section('preferences').currencySymbol);

  /** Entries say when money moved, so they cannot be dated ahead. */
  function checkDate(entryDate) {
    if (entryDate > context.today()) {
      throw validationError('Record money on the day it moves. This date is in the future.', { entryDate: 'This date is in the future' });
    }
  }

  /** Bank and cheque details stay in the entry and out of the log. */
  const auditMoney = (booking, action, summary, { reason = '', after = null } = {}) => context.audit({
    action, entityType: 'booking', entityId: booking.id, entityRef: booking.ref, summary, reason, after,
  });

  function post(booking, sequence, entry) {
    const { text: ref } = context.nextNumber(sequence);
    const id = payments.insert({
      ...entry, ref, bookingId: booking.id, operator: context.requireOperator(), now: context.timestamp(),
    });
    return { id, ref };
  }

  function addAdjustment(booking, entry) {
    const { text: ref } = context.nextNumber('adjustment');
    const amountCents = multiplyCents(entry.unitCents, entry.quantity ?? 1);
    const id = payments.insertAdjustment({
      ...entry, ref, amountCents, bookingId: booking.id, entryDate: context.today(),
      operator: context.requireOperator(), now: context.timestamp(),
    });
    return { id, ref, amountCents };
  }

  const reply = (result, bookingId) => {
    const { outstandingCents, receivedCents, paymentStatus, ref } = services.bookings.require(bookingId);
    return { ...result, bookingId, bookingRef: ref, outstandingCents, receivedCents, paymentStatus };
  };

  const service = {
    list: (filter) => context.read(() => payments.list(filter)),
    entriesOf: (bookingId) => payments.entriesOf(bookingId),
    adjustmentsOf: (bookingId) => payments.adjustmentsOf(bookingId),
    hasEntries: (bookingId) => payments.hasEntries(bookingId),

    /** Q18, Q19: an advance, an instalment and a final payment are the same thing (F-12). */
    record(input) {
      return context.once('payments.record', input, () => {
        context.requireOperator();
        const booking = services.bookings.require(input.bookingId);
        if (booking.status === 'draft') throw invalidState(`${booking.ref} is a draft. Confirm the booking before recording money for it.`);
        if (!bookingActions(booking).recordPayment) throw invalidState(`${booking.ref} is cancelled and nothing is owed for it.`);
        checkDate(input.entryDate);
        const extraCents = input.amountCents - Math.max(booking.outstandingCents, 0);
        if (extraCents > 0 && !input.keepExtra) {
          throw new AppError('OVERPAYMENT',
            `This is ${money(extraCents)} more than the customer owes. Keep the extra as credit, or enter a smaller amount. Nothing was saved.`,
            { extraCents, fields: { amountCents: 'More than the customer owes' } });
        }
        const { bookingId: _bookingId, requestId: _requestId, keepExtra: _keepExtra, ...entry } = input;
        const result = post(booking, 'payment', { ...entry, type: 'payment' });
        auditMoney(booking, 'payment.recorded',
          `Received ${money(input.amountCents)} by ${PAYMENT_METHODS[input.method].toLowerCase()} (${result.ref})`,
          { after: { amountCents: input.amountCents, entryDate: input.entryDate } });
        return reply(result, booking.id);
      });
    },

    /** Joins the caller's transaction. Cancelling a booking uses it too. */
    postRefund({ bookingId, amountCents, entryDate, method, reference = '', reason, notes = '' }) {
      const booking = services.bookings.require(bookingId);
      if (!bookingActions(booking).refund) throw invalidState(`No money is held for ${booking.ref}, so nothing can be refunded.`);
      checkDate(entryDate);
      if (amountCents > booking.receivedCents) {
        throw validationError(`The refund is more than the ${money(booking.receivedCents)} received.`, { amountCents: 'Enter a smaller amount' });
      }
      const result = post(booking, 'refund', { type: 'refund', amountCents, entryDate, method, reference, reason, notes });
      auditMoney(booking, 'refund.recorded',
        `Refunded ${money(amountCents)} by ${PAYMENT_METHODS[method].toLowerCase()} (${result.ref})`,
        { reason, after: { amountCents, entryDate } });
      return result;
    },

    /**
     * FN-01: handing money back does not change the price, so what the customer owes goes up by it.
     * PC-27 (the client, 2026-12-11): there is no price reduction after confirmation, only the discount
     * agreed before it. Price credits recorded before that answer still count.
     */
    refund(input) {
      return context.once('payments.refund', input, () => {
        context.requireOperator();
        const { requestId: _requestId, ...entry } = input;
        return reply(service.postRefund(entry), input.bookingId);
      });
    },

    /**
     * Takes back part or all of one replacement or cancellation charge, in any state after
     * confirming. The charge stays in the records and this credit names it (F-06).
     */
    creditCharge(input) {
      return context.once('payments.creditCharge', input, () => {
        context.requireOperator();
        const charge = payments.findCharge(input.adjustmentId);
        if (!charge) throw notFound('This charge');
        if (!['replacement_charge', 'cancellation_charge'].includes(charge.type)) throw invalidState(`${charge.ref} is not a charge.`);
        if (input.amountCents > charge.openCents) {
          throw validationError(charge.openCents === 0 ? `${charge.ref} was already taken back in full.`
            : `Only ${money(charge.openCents)} of ${charge.ref} is still charged.`, { amountCents: 'Enter a smaller amount' });
        }
        const booking = services.bookings.require(charge.bookingId);
        const credit = addAdjustment(booking, {
          type: 'charge_credit', description: `Reduction: ${charge.description}`, nameSi: charge.nameSi,
          unitCents: input.amountCents, reason: input.reason, lossId: charge.lossId, creditsId: charge.id,
        });
        auditMoney(booking, 'credit.posted', `Reduced ${charge.ref} by ${money(input.amountCents)} (${credit.ref})`,
          { reason: input.reason, after: { amountCents: input.amountCents, charge: charge.ref } });
        return reply({ id: credit.id, ref: credit.ref }, booking.id);
      });
    },

    /**
     * A credit for units found again: their full price, but never more than is still
     * charged, because part of the charge may already have been taken back.
     */
    recoveryQuote({ lossId, quantity, unitCents }) {
      const fullCents = multiplyCents(unitCents, quantity);
      const charge = payments.chargeOfLoss(lossId);
      const amountCents = Math.min(fullCents, charge?.openCents ?? 0);
      return { quantity, unitCents, amountCents, limited: amountCents < fullCents, chargeId: charge?.id ?? null };
    },

    /**
     * FN-03: cancels one entry in full, dated today, so earlier months stay as reported.
     * For typing mistakes and returned cheques. No money is handed back.
     */
    reverse(input) {
      return context.once('payments.reverse', input, () => {
        context.requireOperator();
        const original = payments.find(input.paymentId);
        if (!original) throw notFound('This entry');
        if (original.reversesId) throw invalidState('This entry is a reversal. To bring the money back, record a new payment.');
        if (original.reversedById) throw invalidState(`${original.ref} was already reversed by ${original.reversedByRef}.`);
        const booking = services.bookings.require(original.bookingId);
        const result = post(booking, original.type, {
          type: `${original.type}_reversal`, amountCents: original.amountCents, entryDate: context.today(), method: original.method,
          reference: original.reference, chequeNumber: original.chequeNumber, chequeBank: original.chequeBank,
          reason: input.reason, reversesId: original.id,
        });
        auditMoney(booking, `${original.type}.reversed`, `Reversed ${original.ref} of ${money(original.amountCents)} with ${result.ref}`,
          { reason: input.reason, after: { amountCents: original.amountCents } });
        return reply(result, booking.id);
      });
    },

    // --- Posted by other services, inside their transaction ------------------------

    /** Q14: the full replacement price, once per incident (F-11). */
    addReplacementCharge({ loss, quantity, unitCents }) {
      const booking = services.bookings.require(loss.bookingId);
      const result = addAdjustment(booking, {
        type: 'replacement_charge', description: `${displayName(loss)} (${loss.type})`, nameSi: loss.nameEn ? loss.nameSi : '',
        quantity, unitCents, lossId: loss.id,
      });
      auditMoney(booking, 'charge.posted', `Charged ${money(result.amountCents)} for ${quantity} ${loss.type} ${displayName(loss)} (${result.ref})`,
        { after: { amountCents: result.amountCents, loss: loss.ref } });
      return result;
    },

    /** I-11: the charge stays, and this entry takes back its part. Nothing is posted when nothing is left. */
    addRecoveryCredit({ loss, quantity, reason }) {
      const quote = service.recoveryQuote({ lossId: loss.id, quantity, unitCents: loss.replacementPriceCents });
      if (quote.amountCents === 0) return { amountCents: 0 };
      const booking = services.bookings.require(loss.bookingId);
      // When only part of the charge is left, the credit is that part, shown as one line.
      const result = addAdjustment(booking, {
        type: 'recovery_credit', nameSi: loss.nameEn ? loss.nameSi : '',
        description: quote.limited ? `${displayName(loss)} (${quantity} found, the rest of the charge)` : `${displayName(loss)} (found)`,
        quantity: quote.limited ? 1 : quantity, unitCents: quote.limited ? quote.amountCents : quote.unitCents,
        lossId: loss.id, creditsId: quote.chargeId, reason,
      });
      auditMoney(booking, 'credit.posted', `Credited ${money(result.amountCents)} for ${quantity} ${displayName(loss)} found again (${result.ref})`,
        { reason, after: { amountCents: result.amountCents, loss: loss.ref } });
      return result;
    },

    /** PC-14: only an amount that staff agreed with the customer. */
    addCancellationCharge({ bookingId, amountCents, reason }) {
      const booking = services.bookings.require(bookingId);
      const result = addAdjustment(booking, {
        type: 'cancellation_charge', description: 'Cancellation charge', unitCents: amountCents, reason,
      });
      auditMoney(booking, 'charge.posted', `Charged ${money(amountCents)} for the cancellation (${result.ref})`, { reason, after: { amountCents } });
      return result;
    },
  };
  return service;
}
