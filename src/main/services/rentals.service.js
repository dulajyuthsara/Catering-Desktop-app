import { BOOKING_STATUS } from '../../shared/constants.js';
import { addDays, formatDate } from '../../shared/dates.js';
import { multiplyCents } from '../../shared/money.js';
import { displayName, pluralize } from '../../shared/text.js';
import { bookingActions } from '../domain/booking-status.js';
import { AppError, invalidState, notFound, validationError } from '../domain/errors.js';
import { createRentalRepository } from '../repositories/rentals.repo.js';

/** "Next 7 days" on the send-out and collection lists. */
const WEEK = 7;

const listUnits = (lines) => lines.map(({ line, quantity }) => `${quantity} ${displayName(line)}`).join(', ');

/**
 * Equipment leaving, coming back, missing, damaged and lost (Q11 to Q14).
 *
 * Every unit sent is in exactly one place: still out, back in good condition, back
 * damaged, or confirmed lost. "Missing" is only a mark on units that are still out (I-10).
 */
export function createRentalService(context, services) {
  const rentals = createRentalRepository(context);

  function linesOf(bookingId) {
    return new Map(services.bookings.rentalLines(bookingId).map((line) => [line.id, line]));
  }

  function requireLine(lines, lineId) {
    const line = lines.get(lineId);
    if (!line) throw notFound('This equipment line');
    return line;
  }

  function requireLoss(id, type = null) {
    const loss = rentals.findLoss(id);
    if (!loss || (type && loss.type !== type)) throw notFound('This record');
    return loss;
  }

  /** A trip moves stock now, so it must already have happened. */
  function checkTripDate(tripDate) {
    if (tripDate > context.today()) {
      throw validationError('A trip can be recorded only after it has happened.', { tripDate: 'This date is in the future' });
    }
  }

  function matchLines(lines, requested) {
    const seen = new Set();
    return requested.map((entry, index) => {
      if (seen.has(entry.lineId)) throw validationError('One item is listed twice.', { [`lines.${index}`]: 'Listed twice' });
      seen.add(entry.lineId);
      return { ...entry, index, line: requireLine(lines, entry.lineId) };
    });
  }

  const header = ({ bookingId, tripDate, tripTime, responsiblePerson, vehicle, notes }) => ({
    bookingId, tripDate, tripTime, responsiblePerson, vehicle, notes,
    operator: context.requireOperator(), now: context.timestamp(),
  });

  const auditTrip = (booking, action, summary, reason = '', after = null) => context.audit({
    action, entityType: 'booking', entityId: booking.id, entityRef: booking.ref, summary, reason, after,
  });

  const openMissingTotal = (lineId) => rentals.openMissing(lineId).reduce((total, entry) => total + entry.openQty, 0);

  /** Spreads a quantity over open incidents, oldest first. */
  function spread(quantity, open, apply) {
    let left = quantity;
    for (const entry of open) {
      if (left <= 0) break;
      const part = Math.min(left, entry.openQty);
      apply(entry.id, part);
      left -= part;
    }
  }

  /** Missing units are part of what is out. When fewer are out, the difference was found. */
  function settleMissing(line) {
    const excess = openMissingTotal(line.id) - line.outQty;
    if (excess > 0) {
      spread(excess, rentals.openMissing(line.id), (id, foundQty) => rentals.addToLoss({ id, foundQty, now: context.timestamp() }));
    }
  }

  /** Q13, PC-21: everything still out after the last collection must be returned or paid for. */
  function flagMissing({ booking, line, tripId, tripDate, deadlineOn }) {
    const quantity = line.outQty - openMissingTotal(line.id);
    if (quantity <= 0) return 0;
    rentals.insertLoss({
      ref: context.nextNumber('loss').text, bookingId: booking.id, lineId: line.id, itemId: line.itemId, type: 'missing', quantity,
      reportedOn: tripDate, deadlineOn, returnTripId: tripId, chargeStatus: 'not_applicable',
      operator: context.requireOperator(), now: context.timestamp(),
    });
    return quantity;
  }

  const deadlineFrom = (tripDate) => addDays(tripDate, services.settings.section('preferences').missingDeadlineDays);

  /** Q14: proposes the full replacement price. Staff confirm or waive it (PC-22). */
  function recordIncident({ booking, line, type, quantity, reportedOn, tripId = null, notes = '' }) {
    return rentals.insertLoss({
      ref: context.nextNumber('loss').text, bookingId: booking.id, lineId: line.id, itemId: line.itemId, type, quantity,
      reportedOn, returnTripId: tripId, chargeStatus: 'pending', notes,
      replacementPriceCents: line.replacementPriceCents ?? line.currentReplacementPriceCents,
      operator: context.requireOperator(), now: context.timestamp(),
    });
  }

  /** Writes a collection that was already checked. */
  function postReturn({ booking, trip, entries, isFinalCollection = false, deadlineOn = null, foundLossId = null }) {
    const { text: ref } = context.nextNumber('return');
    const tripId = rentals.insertReturn({ ...header(trip), ref, isFinalCollection: isFinalCollection ? 1 : 0 });
    let damagedQty = 0;
    for (const { line, goodQty, damagedQty: damaged } of entries) {
      rentals.insertReturnLine({ tripId, lineId: line.id, goodQty, damagedQty: damaged });
      const movement = { itemId: line.itemId, bookingId: booking.id, returnTripId: tripId, movedOn: trip.tripDate };
      if (goodQty > 0) services.items.move({ ...movement, type: 'return_good', onHandDelta: goodQty, outDelta: -goodQty });
      if (damaged > 0) {
        const lossId = recordIncident({ booking, line, type: 'damaged', quantity: damaged, reportedOn: trip.tripDate, tripId });
        services.items.move({ ...movement, lossId, type: 'return_damaged', damagedDelta: damaged, outDelta: -damaged });
        damagedQty += damaged;
      }
      if (foundLossId) rentals.addToLoss({ id: foundLossId, foundQty: goodQty + damaged, now: context.timestamp() });
    }
    let missingQty = 0;
    for (const line of linesOf(booking.id).values()) {
      settleMissing(line);
      if (isFinalCollection) missingQty += flagMissing({ booking, line, tripId, tripDate: trip.tripDate, deadlineOn });
    }
    const goodQty = entries.reduce((total, entry) => total + entry.goodQty, 0);
    const details = [
      goodQty > 0 ? `${goodQty} good` : '', damagedQty > 0 ? `${damagedQty} damaged` : '',
      missingQty > 0 ? `${missingQty} missing, to return or pay by ${formatDate(deadlineOn)}` : '',
    ].filter(Boolean).join(', ');
    auditTrip(booking, 'rental.collected', `Collected ${ref}: ${details || 'nothing'}`, '', {
      lines: entries.map(({ line, goodQty: good, damagedQty: damaged }) => ({ code: line.itemCode, good, damaged })),
    });
    const { outQty } = services.bookings.require(booking.id);
    return { tripId, ref, bookingId: booking.id, goodQty, damagedQty, missingQty, outQty, deadlineOn: missingQty > 0 ? deadlineOn : null };
  }

  /** Lost units found in good condition are no longer owed. Those found broken are, in full (Q14, PC-22). */
  const chargeableUnits = (loss) => (loss.type === 'lost' ? loss.quantity - loss.recoveredQty + loss.recoveredDamagedQty : loss.quantity);

  /** F-11: posts the charge once and marks the incident in the same transaction. */

  function charge(loss) {
    const quantity = chargeableUnits(loss);
    if (quantity === 0) throw invalidState('Every unit was found, so there is nothing to charge.');
    if (loss.replacementPriceCents === null) {
      throw new AppError('PRICE_NOT_SET',
        `${displayName(loss)} has no replacement price, so it cannot be charged yet. Set the price on the item, then charge it.`,
        { itemId: loss.itemId });
    }
    rentals.setCharge({
      id: loss.id, chargeStatus: 'charged', chargeReason: '', replacementPriceCents: loss.replacementPriceCents, now: context.timestamp(),
    });
    return services.payments.addReplacementCharge({ loss, quantity, unitCents: loss.replacementPriceCents });
  }

  function waive(loss, reason) {
    rentals.setCharge({
      id: loss.id, chargeStatus: 'waived', chargeReason: reason, replacementPriceCents: loss.replacementPriceCents, now: context.timestamp(),
    });
    context.audit({
      action: 'loss.waived', entityType: 'booking', entityId: loss.bookingId, entityRef: loss.bookingRef, reason,
      summary: `Did not charge for ${loss.quantity} ${loss.type} ${displayName(loss)} (${loss.ref})`,
    });
  }

  function requireCorrectable(trip) {
    if (!trip) throw notFound('This trip');
    if (trip.correctsTripId) throw invalidState('This entry is already a correction. Correct the original trip.');
    const booking = services.bookings.require(trip.bookingId);
    if (booking.status === BOOKING_STATUS.COMPLETED) {
      throw invalidState('This booking is completed. Open it again before correcting a trip.');
    }
    return booking;
  }

  const service = {
    dispatchBoard: (filter) => rentals.dispatchBoard({
      ...filter, until: filter.view === 'today' ? context.today() : addDays(context.today(), WEEK),
    }),
    returnBoard: (filter) => rentals.returnBoard({ ...filter, until: addDays(context.today(), WEEK) }),
    counts: () => ({ ...rentals.boardCounts({ until: addDays(context.today(), WEEK) }), losses: rentals.lossCounts() }),

    /** Everything the send-out and collection pages need for one booking. */
    worksheet: ({ bookingId }) => context.read(() => {
      const booking = services.bookings.require(bookingId);
      return {
        booking,
        actions: bookingActions(booking),
        lines: [...linesOf(bookingId).values()].filter((line) => line.quantity > 0).map((line) => {
          const remainingQty = booking.status === BOOKING_STATUS.CONFIRMED ? line.quantity - line.dispatchedQty : 0;
          return {
            ...line,
            remainingQty,
            missingQty: openMissingTotal(line.id),
            waitingToday: remainingQty > 0 ? services.availability.waitingToday(line.itemId, { bookingId }) : [],
          };
        }),
        trips: service.trips(bookingId),
        deadlineOn: deadlineFrom(context.today()),
      };
    }),

    trips: (bookingId) => ({ dispatches: rentals.dispatches(bookingId), returns: rentals.returns(bookingId) }),
    hasTrips: (bookingId) => rentals.hasTrips(bookingId),

    /**
     * One trip for the dispatch note. Corrections are included (RL-06), and what is still to
     * send is counted as it was after this trip, so a later trip does not change the note.
     */
    dispatchNote: (tripId) => context.read(() => {
      const trip = rentals.findDispatch(tripId);
      if (!trip) throw notFound('This trip');
      if (trip.correctsTripId) {
        const { ref } = rentals.findDispatch(trip.correctsTripId);
        throw invalidState(`${trip.ref} only corrects ${ref}. Print the note of ${ref}, which shows the corrected quantities.`);
      }
      const original = (other) => other.correctsTripId ?? other.id;
      const upToNow = rentals.dispatches(trip.bookingId).filter((other) => original(other) <= trip.id);
      const quantityOn = (trips, lineId) => trips.flatMap((other) => other.lines)
        .filter((line) => line.bookingItemId === lineId).reduce((total, line) => total + line.quantity, 0);
      return {
        trip,
        tripNumber: upToNow.filter((other) => !other.correctsTripId).length,
        booking: services.bookings.require(trip.bookingId),
        lines: [...linesOf(trip.bookingId).values()].map((line) => ({
          itemCode: line.itemCode, nameEn: line.nameEn, nameSi: line.nameSi, bookedQty: line.quantity,
          sentQty: quantityOn(upToNow.filter((other) => original(other) === trip.id), line.id),
          leftQty: line.quantity - quantityOn(upToNow, line.id),
        })).filter((line) => line.sentQty > 0),
      };
    }),

    /** I-07: never more than is in the store or still to send. No override changes this. */
    recordDispatch(input) {
      return context.once('rentals.recordDispatch', input, () => {
        context.requireOperator();
        const booking = services.bookings.require(input.bookingId);
        if (booking.status === BOOKING_STATUS.DRAFT) throw invalidState(`${booking.ref} is a draft. Confirm the booking before sending equipment.`);
        if (booking.status !== BOOKING_STATUS.CONFIRMED) {
          throw invalidState(`${booking.ref} is ${booking.status}, so equipment cannot be sent out for it.`);
        }
        checkTripDate(input.tripDate);
        const entries = matchLines(linesOf(booking.id), input.lines);
        const fields = {};
        let notInStore = false;
        for (const { line, quantity, index } of entries) {
          const remaining = line.quantity - line.dispatchedQty;
          if (quantity > remaining) {
            fields[`lines.${index}.quantity`] = `Only ${remaining} are still to send. To send more, change the booked quantity`;
          } else if (quantity > line.onHandQty) {
            fields[`lines.${index}.quantity`] = `Only ${line.onHandQty} are in the store. Send those now and the rest on another trip`;
            notInStore = true;
          }
        }
        if (Object.keys(fields).length > 0) {
          throw new AppError(notInStore ? 'NOT_ENOUGH_STOCK' : 'VALIDATION', 'The trip was not saved. Check the quantities.', { fields });
        }
        const { text: ref } = context.nextNumber('dispatch');
        const tripId = rentals.insertDispatch({ ...header(input), ref });
        for (const { line, quantity } of entries) {
          rentals.insertDispatchLine({ tripId, lineId: line.id, quantity });
          services.items.move({
            itemId: line.itemId, type: 'dispatch', onHandDelta: -quantity, outDelta: quantity, movedOn: input.tripDate,
            bookingId: booking.id, dispatchTripId: tripId,
          });
        }
        auditTrip(booking, 'rental.dispatched', `Sent out ${ref}: ${listUnits(entries)}`, '',
          { lines: entries.map(({ line, quantity }) => ({ code: line.itemCode, quantity })) });
        const { remainingQty, outQty } = services.bookings.require(booking.id);
        return {
          tripId, ref, bookingId: booking.id, sentQty: entries.reduce((total, entry) => total + entry.quantity, 0), remainingQty, outQty,
        };
      });
    },

    /** I-08: never more than is out. The rest stays out unless this was the last collection. */
    recordReturn(input) {
      return context.once('rentals.recordReturn', input, () => {
        context.requireOperator();
        const booking = services.bookings.require(input.bookingId);
        if (booking.outQty === 0) throw invalidState(`Nothing is out for ${booking.ref}.`);
        checkTripDate(input.tripDate);
        const entries = matchLines(linesOf(booking.id), input.lines);
        const fields = {};
        for (const { line, goodQty, damagedQty, index } of entries) {
          if (goodQty + damagedQty > line.outQty) {
            fields[`lines.${index}.goodQty`] = `Only ${line.outQty} are still out. The rest may belong to another booking of this customer`;
          }
        }
        if (Object.keys(fields).length > 0) throw validationError('The collection was not saved. Check the quantities.', fields);
        if (entries.length === 0 && !input.isFinalCollection) {
          throw validationError('Enter what came back for at least one item.', { lines: 'Enter at least one quantity' });
        }
        const deadlineOn = input.deadlineOn ?? deadlineFrom(input.tripDate);
        if (input.isFinalCollection && deadlineOn < input.tripDate) {
          throw validationError('The return or pay date is before the collection.', { deadlineOn: 'Choose a later date' });
        }
        return postReturn({ booking, trip: input, entries, isFinalCollection: input.isFinalCollection, deadlineOn });
      });
    },

    /** Missing units that the customer brings back later. */
    returnMissing(input) {
      return context.once('rentals.returnMissing', input, () => {
        context.requireOperator();
        const loss = requireLoss(input.lossId, 'missing');
        checkTripDate(input.tripDate);
        if (input.goodQty + input.damagedQty > loss.openQty) {
          throw validationError(`Only ${loss.openQty} are still missing.`, { goodQty: `Use ${loss.openQty} or fewer in total` });
        }
        const booking = services.bookings.require(loss.bookingId);
        const line = requireLine(linesOf(booking.id), loss.bookingItemId);
        return postReturn({
          booking, foundLossId: loss.id,
          trip: { bookingId: booking.id, tripDate: input.tripDate, tripTime: null, responsiblePerson: '', vehicle: '', notes: input.notes },
          entries: [{ line, goodQty: input.goodQty, damagedQty: input.damagedQty }],
        });
      });
    },

    /**
     * RL-06: the original trip stays, and a linked entry holds the difference. Staff type
     * what the trip should have said.
     */
    correctDispatch(input) {
      return context.once('rentals.correctDispatch', input, () => {
        context.requireOperator();
        const trip = rentals.findDispatch(input.tripId);
        const booking = requireCorrectable(trip);
        const recorded = rentals.dispatchedOnTrip(trip.id);
        const entries = matchLines(linesOf(booking.id), input.lines)
          .map((entry) => ({ ...entry, delta: entry.quantity - (recorded.get(entry.lineId) ?? 0) }))
          .filter((entry) => entry.delta !== 0);
        if (entries.length === 0) throw validationError('Nothing is different from what was recorded.');
        const fields = {};
        for (const { line, delta, index } of entries) {
          const field = `lines.${index}.quantity`;
          const removable = line.outQty - openMissingTotal(line.id);
          if (delta > 0 && delta > line.quantity - line.dispatchedQty) fields[field] = `Only ${line.quantity} were booked`;
          else if (delta > 0 && delta > line.onHandQty) fields[field] = `Only ${line.onHandQty} more are in the store`;
          else if (delta < 0 && -delta > removable) {
            fields[field] = `This can go down by ${removable} at most, because the rest was already collected, lost or marked missing`;
          }
        }
        if (Object.keys(fields).length > 0) throw validationError('The correction was not saved. Check the quantities.', fields);
        const { text: ref } = context.nextNumber('dispatch');
        const tripId = rentals.insertDispatch({
          ...header({ ...trip, notes: '' }), ref, correctsTripId: trip.id, reason: input.reason,
        });
        for (const { line, delta } of entries) {
          rentals.insertDispatchLine({ tripId, lineId: line.id, quantity: delta });
          services.items.move({
            itemId: line.itemId, type: 'dispatch_correction', onHandDelta: -delta, outDelta: delta, movedOn: context.today(),
            bookingId: booking.id, dispatchTripId: tripId, reason: input.reason,
          });
        }
        auditTrip(booking, 'rental.dispatch_corrected',
          `Corrected ${trip.ref} with ${ref}: ${entries.map(({ line, delta }) => `${delta > 0 ? '+' : ''}${delta} ${displayName(line)}`).join(', ')}`,
          input.reason);
        return { tripId, ref, bookingId: booking.id };
      });
    },

    correctReturn(input) {
      return context.once('rentals.correctReturn', input, () => {
        context.requireOperator();
        const trip = rentals.findReturn(input.tripId);
        const booking = requireCorrectable(trip);
        const recorded = rentals.returnedOnTrip(trip.id);
        const entries = matchLines(linesOf(booking.id), input.lines).map((entry) => {
          const before = recorded.get(entry.lineId) ?? { goodQty: 0, damagedQty: 0 };
          return { ...entry, goodDelta: entry.goodQty - before.goodQty, damagedDelta: entry.damagedQty - before.damagedQty };
        }).filter((entry) => entry.goodDelta !== 0 || entry.damagedDelta !== 0);
        if (entries.length === 0) throw validationError('Nothing is different from what was recorded.');

        const fields = {};
        for (const { line, goodDelta, damagedDelta, index } of entries) {
          if (line.onHandQty + goodDelta < 0) {
            fields[`lines.${index}.goodQty`] = `Only ${line.onHandQty} are in the store now. The others have left again`;
          } else if (goodDelta + damagedDelta > line.outQty) {
            fields[`lines.${index}.goodQty`] = `Only ${line.outQty} more are still out`;
          }
        }
        if (Object.keys(fields).length > 0) throw validationError('The correction was not saved. Check the quantities.', fields);

        const { text: ref } = context.nextNumber('return');
        const tripId = rentals.insertReturn({
          ...header({ ...trip, notes: '' }), ref, correctsTripId: trip.id, reason: input.reason,
        });
        for (const { line, goodDelta, damagedDelta, index } of entries) {
          if (damagedDelta < 0) removeDamage({ booking, line, trip, tripId, quantity: -damagedDelta, field: `lines.${index}.damagedQty` });
          if (damagedDelta > 0) {
            recordIncident({ booking, line, type: 'damaged', quantity: damagedDelta, reportedOn: trip.tripDate, tripId });
          }
          rentals.insertReturnLine({ tripId, lineId: line.id, goodQty: goodDelta, damagedQty: damagedDelta });
          const netBack = goodDelta + damagedDelta;
          services.items.move({
            itemId: line.itemId, type: 'return_correction', onHandDelta: goodDelta, damagedDelta, outDelta: netBack === 0 ? 0 : -netBack,
            movedOn: context.today(), bookingId: booking.id, returnTripId: tripId, reason: input.reason,
          });
          const now = requireLine(linesOf(booking.id), line.id);
          settleMissing(now);
          // Units that did not come back after all on the last collection are missing too.
          if (trip.isFinalCollection && netBack < 0) {
            flagMissing({ booking, line: now, tripId, tripDate: trip.tripDate, deadlineOn: deadlineFrom(context.today()) });
          }
        }
        auditTrip(booking, 'rental.return_corrected', `Corrected ${trip.ref} with ${ref}`, input.reason, {
          lines: entries.map(({ line, goodDelta, damagedDelta }) => ({ code: line.itemCode, goodDelta, damagedDelta })),
        });
        return { tripId, ref, bookingId: booking.id };
      });
    },

    losses: (filter) => {
      const today = context.today();
      const page = rentals.losses(filter);
      return { ...page, rows: page.rows.map((loss) => withDeadline(loss, today)) };
    },
    lossesOf: (bookingId) => rentals.lossesOf(bookingId).map((loss) => withDeadline(loss, context.today())),

    /**
     * I-11: staff confirm that units are gone, which lowers what the business owns. No
     * date or timer ever does this (I-10).
     */
    confirmLost(input) {
      return context.once('rentals.confirmLost', input, () => {
        context.requireOperator();
        const booking = services.bookings.require(input.bookingId);
        const line = requireLine(linesOf(booking.id), input.lineId);
        const missing = rentals.openMissing(line.id).filter((entry) => !input.missingId || entry.id === input.missingId);
        if (input.missingId && missing.length === 0) throw notFound('This missing record');
        const most = input.missingId ? missing[0].openQty : line.outQty;
        if (input.quantity > most) {
          throw validationError(`Only ${most} ${input.missingId ? 'are still missing' : 'are still out'}.`, { quantity: `Use ${most} or fewer` });
        }
        const lossId = recordIncident({
          booking, line, type: 'lost', quantity: input.quantity, reportedOn: context.today(), notes: input.reason,
        });
        spread(input.quantity, missing, (id, confirmedLostQty) => rentals.addToLoss({ id, confirmedLostQty, now: context.timestamp() }));
        services.items.move({
          itemId: line.itemId, type: 'loss', outDelta: -input.quantity, movedOn: context.today(), bookingId: booking.id,
          lossId, reason: input.reason,
        });
        const loss = requireLoss(lossId);
        context.audit({
          action: 'loss.confirmed', entityType: 'booking', entityId: booking.id, entityRef: booking.ref, reason: input.reason,
          summary: `Confirmed ${input.quantity} ${displayName(line)} as lost (${loss.ref})`,
        });
        if (input.decision === 'charge') charge(loss);
        if (input.decision === 'waive') waive(loss, input.reason);
        return { lossId, ref: loss.ref, bookingId: booking.id };
      });
    },

    /**
     * PC-22: what a charge or a credit for this record comes to, so that staff see the amount
     * before they confirm it. Without a quantity it is everything that can still be charged.
     * For a charged loss, a quantity asks what finding that many good units would credit,
     * which is never more than is still charged (`limited`).
     */
    chargeQuote(input) {
      const loss = requireLoss(input.lossId);
      const unitCents = loss.replacementPriceCents;
      if (loss.chargeStatus === 'charged' && input.quantity !== null) {
        const { chargeId: _chargeId, ...quote } = services.payments.recoveryQuote({ lossId: loss.id, quantity: input.quantity, unitCents });
        return quote;
      }
      const quantity = input.quantity ?? chargeableUnits(loss);
      return { quantity, unitCents, amountCents: unitCents === null ? null : multiplyCents(unitCents, quantity), limited: false };
    },

    chargeLoss(input) {
      return context.once('rentals.chargeLoss', input, () => {
        context.requireOperator();
        const loss = requireLoss(input.lossId);
        if (loss.type === 'missing') throw invalidState('Missing units are charged after they are confirmed as lost.');
        if (loss.chargeStatus === 'charged') throw invalidState(`${loss.ref} was already charged.`);
        const { ref } = charge(loss);
        return { lossId: loss.id, bookingId: loss.bookingId, adjustmentRef: ref };
      });
    },

    waiveLoss(input) {
      return context.write(() => {
        context.requireOperator();
        const loss = requireLoss(input.lossId);
        if (loss.chargeStatus !== 'pending') throw invalidState(`There is no open charge for ${loss.ref}.`);
        waive(loss, input.reason);
        return { lossId: loss.id, bookingId: loss.bookingId };
      });
    },

    /** I-09: damaged units return to the shelf or leave the business only on purpose. */
    resolveDamage(input) {
      return context.once('rentals.resolveDamage', input, () => {
        context.requireOperator();
        const { action, quantity, reason } = input;
        const loss = requireLoss(input.lossId, 'damaged');
        if (quantity > loss.openQty) throw validationError(`Only ${loss.openQty} are still damaged.`, { quantity: `Use ${loss.openQty} or fewer` });
        const repaired = action === 'repair';
        rentals.addToLoss({ id: loss.id, [repaired ? 'repairedQty' : 'writtenOffQty']: quantity, now: context.timestamp() });
        services.items.move({
          itemId: loss.itemId, type: action, onHandDelta: repaired ? quantity : 0, damagedDelta: -quantity, movedOn: context.today(),
          bookingId: loss.bookingId, lossId: loss.id, reason,
        });
        context.audit({
          action: `loss.${repaired ? 'repaired' : 'written_off'}`, entityType: 'booking', entityId: loss.bookingId,
          entityRef: loss.bookingRef, reason,
          summary: `${repaired ? 'Repaired' : 'Threw away'} ${quantity} damaged ${displayName(loss)} (${loss.ref})`,
        });
        return { lossId: loss.id, itemId: loss.itemId };
      });
    },

    /** Damage repaired or thrown away from the item page closes the oldest incidents. */
    settleDamage({ itemId, type }) {
      const open = rentals.openDamage(itemId);
      const total = open.reduce((sum, entry) => sum + entry.openQty, 0);
      const damagedQty = services.items.requireForBooking([itemId]).get(itemId).damagedQty;
      spread(total - damagedQty, open, (id, part) => rentals.addToLoss({
        id, [type === 'repair' ? 'repairedQty' : 'writtenOffQty']: part, now: context.timestamp(),
      }));
    },

    /** I-11: the loss and its charge stay. New entries bring the units and the money back. */
    recoverLoss(input) {
      return context.once('rentals.recoverLoss', input, () => {
        context.requireOperator();
        const { goodQty, damagedQty, reason } = input;
        const loss = requireLoss(input.lossId, 'lost');
        const quantity = goodQty + damagedQty;
        if (quantity > loss.openQty) throw validationError(`Only ${loss.openQty} are still lost.`, { goodQty: `Use ${loss.openQty} or fewer in total` });
        const movement = { itemId: loss.itemId, movedOn: context.today(), bookingId: loss.bookingId, lossId: loss.id, reason };
        if (goodQty > 0) services.items.move({ ...movement, type: 'recovery_good', onHandDelta: goodQty });
        if (damagedQty > 0) services.items.move({ ...movement, type: 'recovery_damaged', damagedDelta: damagedQty });
        rentals.addToLoss({ id: loss.id, recoveredQty: quantity, recoveredDamagedQty: damagedQty, now: context.timestamp() });
        context.audit({
          action: 'loss.recovered', entityType: 'booking', entityId: loss.bookingId, entityRef: loss.bookingRef, reason,
          summary: `Found ${pluralize(quantity, 'unit')} of ${displayName(loss)} that ${quantity === 1 ? 'was' : 'were'} lost (${loss.ref})`
            + (damagedQty > 0 ? `, ${damagedQty} of them damaged and still charged` : ''),
        });
        // Only units found in good condition are credited. Broken ones stay charged (Q14, PC-22).
        let creditCents = 0;
        if (loss.chargeStatus === 'charged' && goodQty > 0) {
          creditCents = services.payments.addRecoveryCredit({ loss, quantity: goodQty, reason }).amountCents;
        } else if (loss.chargeStatus === 'pending' && chargeableUnits(requireLoss(loss.id)) === 0) {
          waive(loss, 'Everything was found in good condition before it was charged');
        }
        return { lossId: loss.id, bookingId: loss.bookingId, creditCents };
      });
    },
  };

  /**
   * Takes damage off a corrected trip. The facts of an incident are fixed, so it is closed
   * and, if some damage remains, recorded again with the right quantity.
   */
  function removeDamage({ booking, line, trip, tripId, quantity, field }) {
    const incidents = rentals.damageOnTrip({ tripId: trip.id, lineId: line.id });
    if (incidents.some((incident) => incident.chargeStatus !== 'pending' || incident.resolvedQty > 0)) {
      throw validationError('This damage was already charged, waived, repaired or thrown away, so the trip cannot be changed. To take back a charge, use Reduce charge beside it on the Money tab of the booking.',
        { [field]: 'Already settled' });
    }
    for (const incident of incidents) rentals.voidLoss({ id: incident.id, now: context.timestamp() });
    const left = incidents.reduce((total, incident) => total + incident.quantity, 0) - quantity;
    if (left > 0) recordIncident({ booking, line, type: 'damaged', quantity: left, reportedOn: trip.tripDate, tripId });
  }

  return service;
}

const withDeadline = (loss, today) => ({
  ...loss, isPastDeadline: loss.type === 'missing' && loss.openQty > 0 && loss.deadlineOn < today,
});
