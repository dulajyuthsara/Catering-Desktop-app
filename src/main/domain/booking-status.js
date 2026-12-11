import { BOOKING_STATUS } from '../../shared/constants.js';

const { DRAFT, CONFIRMED, COMPLETED, CANCELLED } = BOOKING_STATUS;

/**
 * What staff may do with a booking now. Screens use it to show the right buttons and
 * services use it to refuse everything else, so the two cannot disagree.
 *
 * The balance never limits an operational step: a finished event may still be unpaid,
 * and a paid one may still have equipment out.
 */
export function bookingActions(booking) {
  const { status, rentalStatus, cateringStatus, outQty, remainingQty, dispatchedQty } = booking;
  const cateringDone = cateringStatus === 'not_applicable' || cateringStatus === 'served';
  const rentalDone = rentalStatus === 'not_applicable' || rentalStatus === 'closed';
  return {
    editDraft: status === DRAFT,
    confirm: status === DRAFT,
    amend: status === CONFIRMED,
    cancel: status === DRAFT || status === CONFIRMED,
    cancelWithCharge: cancellationMayCharge(booking),
    complete: status === CONFIRMED && cateringDone && rentalDone,
    reopen: status === COMPLETED,
    updatePreparation: status === CONFIRMED && cateringStatus !== 'not_applicable',
    dispatch: status === CONFIRMED && remainingQty > 0,
    // I-12: equipment of a cancelled booking still has to come back.
    collect: status !== DRAFT && outQty > 0,
    correctTrips: status !== DRAFT && status !== COMPLETED && dispatchedQty > 0,
    // A cancelled booking may still owe a charge, or money handed back before a cheque was returned.
    // Only what is still owed counts: a charge that was paid or taken back asks for nothing.
    recordPayment: status === CONFIRMED || status === COMPLETED || (status === CANCELLED && booking.outstandingCents > 0),
    refund: status !== DRAFT && booking.receivedCents > 0,
    // PC-29: a quotation, printed or saved as a PDF, before and after the customer says yes.
    quote: status === DRAFT || status === CONFIRMED,
    issueInvoice: (status === CONFIRMED || status === COMPLETED || booking.billableCents > 0)
      && status !== DRAFT && booking.activeInvoiceCount === 0,
  };
}

/** Why a booking cannot be completed yet, in words staff can act on. */
export function completionBlockers(booking) {
  const blockers = [];
  if (!['not_applicable', 'served'].includes(booking.cateringStatus)) blockers.push('The food is not marked as served.');
  if (booking.remainingQty > 0) {
    blockers.push(`${booking.remainingQty} units are booked but not sent. Send them, or reduce the booked quantity.`);
  }
  if (booking.outQty > 0) blockers.push(`${booking.outQty} units are still with the customer.`);
  return blockers;
}

/**
 * Q21: nothing is owed when a booking is cancelled before vegetables are ordered or cooking starts.
 * PC-31 (answered by the project owner on 2026-12-09: "charge"): once equipment has been sent to the
 * customer, a charge may be recorded too, also when the booking has no food. Staff type the agreed
 * amount; the program never adds one by itself (PC-14).
 */
export function cancellationMayCharge(booking) {
  if (booking.status !== CONFIRMED) return false;
  // The recorded times, not the food lines: food removed after the vegetables were ordered still passed Q21's point.
  const preparationStarted = Boolean(booking.ingredientsOrderedAt || booking.cookingStartedAt || booking.servedAt);
  return preparationStarted || booking.dispatchedQty > 0;
}

/**
 * F-08: what `v_booking_balances` will give once the booking is cancelled, before any cancellation charge or
 * refund. Cancelling stops the agreed price and its price reductions from counting; charges, charge credits and
 * money received stay. The cancel window adds only what staff type.
 */
export function outstandingIfCancelled(booking) {
  if (booking.status !== CONFIRMED) return booking.outstandingCents;
  return booking.outstandingCents - booking.priceCents + booking.priceCreditCents;
}

/** Where preparation stood, for the cancellation record (Q21, PC-14). */
export function preparationState(booking) {
  if (booking.cateringStatus === 'not_applicable') return 'not_applicable';
  if (booking.servedAt) return 'served';
  if (booking.cookingStartedAt) return 'cooking_started';
  if (booking.ingredientsOrderedAt) return 'ingredients_ordered';
  return 'not_started';
}
