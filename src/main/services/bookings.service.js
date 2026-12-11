import { BOOKING_STATUS } from '../../shared/constants.js';
import { formatMoney } from '../../shared/money.js';
import { displayName, pluralize, searchKey } from '../../shared/text.js';
import { assembleBooking, describeChanges, toInput } from '../domain/booking-draft.js';
import { bookingActions, cancellationMayCharge, completionBlockers, outstandingIfCancelled, preparationState } from '../domain/booking-status.js';
import { AppError, invalidState, notFound, staleVersion, validationError } from '../domain/errors.js';
import { createBookingRepository } from '../repositories/bookings.repo.js';

const { DRAFT, CONFIRMED, COMPLETED, CANCELLED } = BOOKING_STATUS;

const STAGES = ['pending', 'ingredients_ordered', 'cooking_started', 'served'];
const STAGE_TEXT = {
  pending: 'not started', ingredients_ordered: 'ingredients ordered', cooking_started: 'cooking started', served: 'served',
};

export function createBookingService(context, services) {
  const bookings = createBookingRepository(context);

  function requireBooking(id) {
    const booking = bookings.find(id);
    if (!booking) throw notFound('This booking');
    return booking;
  }

  function requireVersion(booking, version) {
    if (booking.version !== version) throw staleVersion(`Booking ${booking.ref}`);
  }

  const loadLines = (id) => ({
    rentals: bookings.rentalLines(id), menus: bookings.menus(id), extras: bookings.extras(id), sets: bookings.setLines(id),
  });

  /** Joins what staff typed with catalogue details, agreed prices and totals. */
  function assemble(input, { stored = { rentals: [], menus: [], sets: [] }, booking = null, confirmed = false } = {}) {
    const inputSets = input.sets ?? [];
    const equipmentSets = services.equipmentSets.requireForBooking([...new Set(inputSets.map((line) => line.setId))]);
    // ADR 0011: a set's items are item lines too, from the booking's copy or, for a new set, the catalogue's.
    const storedSets = stored.sets ?? [];
    const itemIds = new Set([
      ...input.rentals.map((line) => line.itemId),
      ...[...equipmentSets.values(), ...storedSets].flatMap((set) => set.items.map((item) => item.itemId)),
    ]);
    return assembleBooking(input, {
      stored,
      confirmed,
      customer: input.customerId ? services.customers.find(input.customerId) : null,
      previousCustomerId: booking?.customerId ?? null,
      items: services.items.requireForBooking([...itemIds]),
      equipmentSets,
      menuItems: services.menuItems.requireForBooking(
        [...new Set(input.menus.flatMap((menu) => menu.items.map((item) => item.menuItemId)))],
      ),
      // PC-27: a confirmed booking keeps the discount it was confirmed with.
      storedDiscount: booking ? { cents: booking.discountCents, reason: booking.discountReason, bp: booking.discountBp ?? null } : null,
      today: context.today(),
    });
  }

  /**
   * Units each item needs, split into what is already out and what must still go. An
   * item that is all back needs nothing, so another booking's shortage is not its own.
   */
  function assessStock(bookingId, draft, onlyItems = null) {
    const { dispatchDate: from, returnDate: to } = draft.header;
    if (draft.rentals.length === 0 || !from || !to) return [];
    const needs = new Map(draft.rentals
      .filter((line) => !onlyItems || onlyItems.has(line.itemId))
      .map((line) => [line.itemId, { out: line.outQty, remaining: line.quantity - line.dispatchedQty }])
      .filter(([, need]) => need.out + need.remaining > 0));
    return services.availability.assess({ bookingId, from, to, needs });
  }

  /** AV-16: dates that are over are not checked for stock, and the audit entry says so. */
  function skippedCheck(assessment) {
    const items = assessment.filter((item) => !item.checked).length;
    return items === 0 ? { text: '', after: {} }
      : { text: '. Its dates are over, so stock was not checked', after: { stockNotChecked: items } };
  }

  /**
   * ADR 0011: a set's price is for its contents. A draft may take a set's new catalogue price only
   * while the catalogue set still holds what the booking copied; a set that changed is a new
   * agreement, so staff remove it and add it again.
   */
  function sameContents(stored) {
    if (stored.length === 0) return new Set();
    const catalogue = services.equipmentSets.requireForBooking(stored.map((set) => set.setId));
    const key = (items) => items.map((item) => `${item.itemId}x${item.quantity}`).sort().join(',');
    return new Set(stored.filter((set) => key(set.items) === key(catalogue.get(set.setId).items)).map((set) => set.setId));
  }

  /** PC-27: the activity log names a discount where it is given and where it is agreed. */
  const discountOf = ({ discountCents, discountBp, discountReason }) => (discountCents > 0 || discountBp
    ? { discountCents, ...(discountBp ? { discountBp } : {}), discountReason } : {});

  /** `message` may be a function of the problems, for screens that show only the message. */
  function refuseProblems(draft, { toConfirm, message }) {
    const problems = draft.problems.filter((problem) => toConfirm || problem.blocks === 'save');
    if (problems.length === 0) return;
    throw new AppError('VALIDATION', typeof message === 'function' ? message(problems) : message, {
      fields: Object.fromEntries(problems.map((problem) => [problem.field, problem.message])), problems,
    });
  }

  /**
   * I-06. Without an override a shortage stops here, with everything staff need to call
   * the customers. With one, the figures are compared with those staff saw, so nobody
   * accepts a shortage that grew in the meantime.
   */
  function settleShortage({ booking, draft, assessment, override }) {
    const short = assessment.filter((item) => item.shortQty > 0);
    if (short.length === 0) return 0;
    const seen = new Map((override?.seen ?? []).map((entry) => [entry.itemId, entry.shortQty]));
    const grew = short.some((item) => item.shortQty > (seen.get(item.itemId) ?? 0));
    if (!override || grew) {
      throw new AppError(
        'STOCK_SHORTAGE',
        `${pluralize(short.length, 'item is', 'items are')} short for these dates. Nothing was changed.`,
        { items: short, changed: Boolean(override) },
      );
    }
    const operator = context.requireOperator();
    for (const item of short) {
      bookings.insertOverride({
        bookingId: booking.id, itemId: item.itemId, from: draft.header.dispatchDate, to: draft.header.returnDate,
        requestedQty: item.requestedQty, availableQty: item.availableQty, shortQty: item.shortQty, peakDate: item.peakDate,
        reason: override.reason, operator, now: context.timestamp(),
      });
    }
    context.audit({
      action: 'booking.shortage_accepted', entityType: 'booking', entityId: booking.id, entityRef: booking.ref,
      summary: `Accepted a shortage: ${short.map((item) => `${item.shortQty} ${displayName(item)}`).join(', ')}`,
      reason: override.reason,
      after: short.map(({ itemId, requestedQty, availableQty, shortQty, peakDate }) => (
        { itemId, requestedQty, availableQty, shortQty, peakDate })),
    });
    return short.length;
  }

  const headerOf = (draft, ref) => ({
    ...draft.header, transportRequired: draft.header.transportRequired ? 1 : 0,
    cateringTotalCents: draft.pricing.cateringTotalCents, rentalTotalCents: draft.pricing.rentalTotalCents,
    extrasTotalCents: draft.pricing.extrasTotalCents, contractTotalCents: draft.pricing.contractTotalCents,
    searchKey: searchKey(ref, draft.header.eventName, draft.header.venue),
  });

  function saveLines(bookingId, draft, stored) {
    const kept = new Set(draft.rentals.map((line) => line.id).filter(Boolean));
    for (const line of stored.rentals) {
      if (kept.has(line.id)) continue;
      if (line.hasTrips) bookings.emptyRental(line.id);
      else bookings.removeRental(line.id);
    }
    draft.rentals.forEach((line, index) => {
      const row = {
        bookingId, itemCode: line.itemCode, nameEn: line.nameEn, nameSi: line.nameSi, quantity: line.quantity,
        setQty: line.setQty, unitPriceCents: line.unitPriceCents, cataloguePriceCents: line.cataloguePriceCents,
        replacementPriceCents: line.replacementPriceCents, sortOrder: index,
      };
      if (line.id) bookings.updateRental({ ...row, id: line.id });
      else bookings.insertRental({ ...row, itemId: line.itemId });
    });
    // Written with the item lines and their set_qty, in the same transaction (ADR 0011).
    bookings.replaceSets(bookingId, draft.sets);
    bookings.replaceMenus(bookingId, draft.menus);
    bookings.replaceExtras(bookingId, draft.extras);
  }

  function save(booking, draft, stored, { version, revisionStep = 0 }) {
    const changes = bookings.update({
      ...headerOf(draft, booking.ref), id: booking.id, version, revisionStep, now: context.timestamp(),
    });
    if (changes !== 1) throw staleVersion(`Booking ${booking.ref}`);
    saveLines(booking.id, draft, stored);
  }

  function moveTo(booking, status, { reason = '', column, action, summary, after = null }) {
    const now = context.timestamp();
    bookings.setStatus({ id: booking.id, status, column, now });
    bookings.insertHistory({
      bookingId: booking.id, fromStatus: booking.status, toStatus: status, reason, operator: context.requireOperator(), now,
    });
    context.audit({
      action, entityType: 'booking', entityId: booking.id, entityRef: booking.ref, summary, reason,
      before: { status: booking.status }, after: { status, ...after },
    });
  }

  const reply = (id) => {
    const { ref, version, status } = requireBooking(id);
    return { id, ref, version, status };
  };

  const service = {
    find: (id) => bookings.find(id),
    require: requireBooking,
    rentalLines: (id) => bookings.rentalLines(id),
    lines: loadLines,

    list(filter = {}) {
      return context.read(() => {
        const shortages = new Set(services.availability.conflicts()
          .flatMap((conflict) => conflict.bookings.map((booking) => booking.bookingId)));
        const page = bookings.list({ ...filter, shortageIds: filter.shortage ? [...shortages] : null });
        return { ...page, rows: page.rows.map((row) => ({ ...row, hasShortage: shortages.has(row.id) })) };
      });
    },

    counts: () => bookings.counts(),

    /** Everything one booking page shows, read at one moment. */
    get: (id) => context.read(() => {
      const booking = requireBooking(id);
      const { rentals, menus, extras, sets } = loadLines(id);
      const draft = assemble(toInput(booking, { rentals, menus, extras, sets }), {
        stored: { rentals, menus, sets }, booking, confirmed: booking.status !== DRAFT,
      });
      const isOpen = booking.status === DRAFT || booking.status === CONFIRMED;
      // A set whose contents changed in the catalogue is not a price change: it stays as copied.
      const priceOnly = booking.status === DRAFT ? sameContents(sets) : new Set();
      const assessment = isOpen ? assessStock(id, draft) : [];
      return {
        ...booking,
        rentals: rentals.filter((line) => line.quantity > 0),
        menus: menus.map((menu, index) => ({ ...menu, estimate: draft.pricing.menus[index] })),
        sets,
        extras,
        subtotalCents: draft.pricing.subtotalCents,
        cateringEstimate: draft.pricing.cateringEstimate,
        shortages: assessment.filter((item) => item.shortQty > 0),
        overrides: bookings.overrides(id),
        // A draft keeps its prices until staff choose to update them (F-05).
        changedPrices: booking.status === DRAFT
          ? rentals.filter((line) => line.quantity > line.setQty && line.cataloguePriceCents !== line.currentPriceCents).length
            + sets.filter((set) => priceOnly.has(set.setId) && set.cataloguePriceCents !== set.currentPriceCents).length
            + menus.flatMap((menu) => menu.items).filter((item) => item.unitPriceCents !== item.currentPriceCents).length
          : 0,
        cancellation: bookings.cancellation(id),
        preparationState: preparationState(booking),
        outstandingIfCancelledCents: outstandingIfCancelled(booking),
        trips: services.rentals.trips(id),
        losses: services.rentals.lossesOf(id),
        payments: services.payments.entriesOf(id),
        adjustments: services.payments.adjustmentsOf(id),
        invoices: services.invoices.listOf(id),
        history: bookings.history(id),
        actions: bookingActions(booking),
        completionBlockers: booking.status === CONFIRMED ? completionBlockers(booking) : [],
      };
    }),

    /**
     * Totals, stock and open points for what is on the screen, saved or not. The
     * interface never calculates money or availability itself.
     */
    quote: ({ id = null, ...input }) => context.read(() => {
      const booking = id ? requireBooking(id) : null;
      const stored = booking ? loadLines(id) : { rentals: [], menus: [], extras: [], sets: [] };
      const draft = assemble(input, { stored, booking, confirmed: booking?.status === CONFIRMED });
      const datesValid = !draft.problems.some((problem) => problem.about === 'period');
      const checked = datesValid && draft.header.dispatchDate !== null;
      const items = checked ? assessStock(id ?? 0, draft) : [];
      return {
        header: draft.header,
        pricing: draft.pricing,
        rentals: draft.rentals,
        sets: draft.sets,
        menus: draft.menus,
        problems: draft.problems,
        warnings: draft.warnings,
        stock: {
          status: stockStatus(draft, checked, items),
          items,
        },
      };
    }),

    saveDraft(input) {
      return context.once('bookings.saveDraft', input, () => {
        const operator = context.requireOperator();
        const { requestId: _requestId, ...details } = input;
        const draft = assemble(details);
        refuseProblems(draft, { toConfirm: false, message: 'The draft was not saved. Some details need attention.' });
        const { text: ref } = context.nextNumber('booking');
        const now = context.timestamp();
        const id = bookings.insert({ ...headerOf(draft, ref), ref, operator, now });
        saveLines(id, draft, { rentals: [], sets: [] });
        bookings.insertHistory({ bookingId: id, fromStatus: null, toStatus: DRAFT, reason: '', operator, now });
        context.audit({
          action: 'booking.created', entityType: 'booking', entityId: id, entityRef: ref,
          summary: `Saved a draft for ${draft.header.eventName}`, after: { totalCents: draft.pricing.contractTotalCents, ...discountOf(draft.header) },
        });
        return reply(id);
      });
    },

    updateDraft({ id, version, ...input }) {
      return context.write(() => {
        context.requireOperator();
        const booking = requireBooking(id);
        if (booking.status !== DRAFT) throw invalidState(`Booking ${booking.ref} is no longer a draft. Open it again to change it.`);
        requireVersion(booking, version);
        const stored = loadLines(id);
        const draft = assemble(input, { stored, booking });
        refuseProblems(draft, { toConfirm: false, message: 'The draft was not saved. Some details need attention.' });
        save(booking, draft, stored, { version });
        context.audit({
          action: 'booking.draft_changed', entityType: 'booking', entityId: id, entityRef: booking.ref,
          summary: 'Changed the draft', after: { changes: describeChanges(booking, stored, draft) },
        });
        return reply(id);
      });
    },

    /** Replaces catalogue prices in a draft. A price staff agreed by hand stays. */
    refreshPrices({ id, version }) {
      return context.write(() => {
        context.requireOperator();
        const booking = requireBooking(id);
        if (booking.status !== DRAFT) throw invalidState('Only a draft can take the current prices. Confirmed prices stay as agreed.');
        requireVersion(booking, version);
        const stored = loadLines(id);
        const input = toInput(booking, stored);
        const copied = new Set(stored.rentals
          .filter((line) => line.unitPriceCents === line.cataloguePriceCents).map((line) => line.itemId));
        for (const line of input.rentals) if (copied.has(line.itemId)) line.unitPriceCents = null;
        // A set takes the new price only while its contents are what the booking copied (ADR 0011).
        const unchanged = sameContents(stored.sets);
        const copiedSets = new Set(stored.sets
          .filter((set) => unchanged.has(set.setId) && set.unitPriceCents === set.cataloguePriceCents).map((set) => set.setId));
        for (const line of input.sets) if (copiedSets.has(line.setId)) line.unitPriceCents = null;
        // Keep the line identity and forget the copied prices. A set keeps the contents it was added with.
        const draft = assemble(input, {
          stored: {
            rentals: stored.rentals.map((line) => ({ ...line, forgetPrices: true })), menus: [],
            sets: stored.sets.map((set) => ({ ...set, forgetPrices: unchanged.has(set.setId) })),
          },
          booking,
        });
        // The booking page shows only the message, so it names the problems (P9-R4).
        refuseProblems(draft, {
          toConfirm: false, message: (problems) => `The prices were not updated. ${problems.map((problem) => `${problem.message}.`).join(' ')}`,
        });
        save(booking, draft, stored, { version });
        context.audit({
          action: 'booking.prices_updated', entityType: 'booking', entityId: id, entityRef: booking.ref,
          summary: 'Updated the draft to current prices',
          before: { totalCents: booking.contractTotalCents }, after: { totalCents: draft.pricing.contractTotalCents },
        });
        return reply(id);
      });
    },

    /** I-04: reserves stock at once. No payment is needed (Q10, Q18, F-12). */
    confirm({ id, version, override = null }) {
      return context.write(() => {
        context.requireOperator();
        const booking = requireBooking(id);
        if (booking.status !== DRAFT) throw invalidState(`Booking ${booking.ref} is already ${booking.status}.`);
        requireVersion(booking, version);
        const stored = loadLines(id);
        const draft = assemble(toInput(booking, stored), { stored, booking });
        refuseProblems(draft, { toConfirm: true, message: 'The booking was not confirmed. Some details are missing.' });
        const assessment = assessStock(id, draft);
        const shortItems = settleShortage({ booking, draft, assessment, override });
        const skipped = skippedCheck(assessment);
        moveTo(booking, CONFIRMED, {
          column: 'confirmed_at', action: 'booking.confirmed', reason: shortItems > 0 ? override.reason : '',
          summary: `${shortItems > 0 ? 'Confirmed the booking with a shortage' : 'Confirmed the booking'}${skipped.text}`,
          after: { totalCents: booking.contractTotalCents, ...discountOf(booking), ...skipped.after },
        });
        return { ...reply(id), shortItems };
      });
    },

    /**
     * Changes a confirmed booking. Agreed prices stay, and stock is checked again only
     * where the change asks for more units or other dates, so that fixing a phone number
     * is never blocked by a shortage somebody already accepted.
     */
    amend({ id, version, override = null, ...input }) {
      return context.write(() => {
        context.requireOperator();
        const booking = requireBooking(id);
        if (booking.status !== CONFIRMED) throw invalidState(`Booking ${booking.ref} is ${booking.status}, so it cannot be changed.`);
        requireVersion(booking, version);
        const stored = loadLines(id);
        const draft = assemble(input, { stored, booking, confirmed: true });
        if (draft.rentals.length === 0 && draft.menus.length === 0) {
          throw invalidState('A confirmed booking needs food or equipment. To drop everything, cancel the booking.');
        }
        if (booking.customerId !== draft.header.customerId && service.hasActivity(booking)) {
          throw validationError('This booking already has payments, trips or an invoice, so it stays with its customer.',
            { customerId: 'Cannot be changed now' });
        }
        refuseProblems(draft, { toConfirm: true, message: 'The changes were not saved. Some details need attention.' });
        // A price reduction is never larger than the price it reduces.
        if (draft.pricing.contractTotalCents < booking.priceCreditCents) {
          const { currencySymbol } = services.settings.section('preferences');
          throw invalidState(`The new price of ${formatMoney(draft.pricing.contractTotalCents, currencySymbol)} is lower than the `
            + `${formatMoney(booking.priceCreditCents, currencySymbol)} already taken off it. Nothing was saved.`);
        }

        const datesChanged = draft.header.dispatchDate !== booking.dispatchDate || draft.header.returnDate !== booking.returnDate;
        const before = new Map(stored.rentals.map((line) => [line.itemId, line.quantity]));
        const raised = new Set(draft.rentals
          .filter((line) => datesChanged || line.quantity > (before.get(line.itemId) ?? 0)).map((line) => line.itemId));
        const assessment = raised.size === 0 ? [] : assessStock(id, draft, raised);
        const shortItems = settleShortage({ booking, draft, assessment, override });
        const skipped = skippedCheck(assessment);

        const changes = describeChanges(booking, stored, draft);
        save(booking, draft, stored, { version, revisionStep: changes.some((change) => change.billed) ? 1 : 0 });
        context.audit({
          action: 'booking.amended', entityType: 'booking', entityId: id, entityRef: booking.ref,
          summary: `${changes.length > 0 ? `Changed the booking: ${changes.map((change) => change.text).join('; ').slice(0, 900)}`
            : 'Saved the booking without changes'}${skipped.text}`,
          reason: shortItems > 0 ? override.reason : '',
          before: { totalCents: booking.contractTotalCents },
          after: { totalCents: draft.pricing.contractTotalCents, changes, ...skipped.after },
        });
        return { ...reply(id), shortItems };
      });
    },

    hasActivity: (booking) => booking.dispatchedQty > 0 || booking.paidCents > 0 || booking.refundedCents > 0
      || services.rentals.hasTrips(booking.id) || services.payments.hasEntries(booking.id)
      || services.invoices.listOf(booking.id).length > 0,

    /** Q21: the moment vegetables are ordered or cooking starts decides what may be owed. */
    setPreparation({ id, version, stage, reason = '' }) {
      return context.write(() => {
        context.requireOperator();
        const booking = requireBooking(id);
        if (!bookingActions(booking).updatePreparation) throw invalidState('Food preparation can be recorded only for a confirmed booking with food.');
        requireVersion(booking, version);
        const current = preparationState(booking);
        const from = STAGES.indexOf(current === 'not_started' ? 'pending' : current);
        const to = STAGES.indexOf(stage);
        if (to === from) return reply(id);
        if (to < from && reason === '') {
          throw validationError('Going back changes a recorded fact, so a reason is needed.', { reason: 'Write a short reason' });
        }
        const now = context.timestamp();
        const reached = (index, existing) => (to >= index ? existing ?? now : null);
        bookings.setPreparation({
          id, now,
          ingredientsOrderedAt: reached(1, booking.ingredientsOrderedAt),
          cookingStartedAt: reached(2, booking.cookingStartedAt),
          servedAt: reached(3, booking.servedAt),
        });
        context.audit({
          action: 'booking.preparation', entityType: 'booking', entityId: id, entityRef: booking.ref, reason,
          summary: `Food: ${STAGE_TEXT[stage]}`, before: { stage: STAGES[from] }, after: { stage },
        });
        return reply(id);
      });
    },

    /**
     * I-12: releases only what was not sent. Equipment with the customer stays out until
     * it is collected. Nothing is charged or refunded unless staff say so (PC-14). Q21 and PC-31:
     * a charge is possible once food preparation has started or equipment has been sent out.
     */
    cancel(input) {
      return context.once('bookings.cancel', input, () => {
        const operator = context.requireOperator();
        const { id, version, reason, chargeCents, refund, notes } = input;
        const booking = requireBooking(id);
        if (!bookingActions(booking).cancel) throw invalidState(`Booking ${booking.ref} is ${booking.status}, so it cannot be cancelled.`);
        requireVersion(booking, version);
        const state = preparationState(booking);
        if (chargeCents > 0 && !cancellationMayCharge(booking)) {
          throw validationError('Nothing is owed when a booking is cancelled before food preparation starts and before any equipment is sent, so no charge can be added.',
            { chargeCents: 'Not possible before preparation starts or equipment is sent' });
        }
        moveTo(booking, CANCELLED, {
          column: 'cancelled_at', action: 'booking.cancelled', reason,
          summary: `Cancelled the booking${booking.outQty > 0 ? `. ${pluralize(booking.outQty, 'unit')} still to collect` : ''}`,
          after: { chargeCents, preparation: state, unitsSent: booking.dispatchedQty, unitsStillOut: booking.outQty },
        });
        if (chargeCents > 0) services.payments.addCancellationCharge({ bookingId: id, amountCents: chargeCents, reason });
        if (refund) services.payments.postRefund({ bookingId: id, reason: `Booking cancelled: ${reason}`, ...refund });
        const { receivedCents } = requireBooking(id);
        bookings.insertCancellation({
          bookingId: id, cancelledOn: context.today(), reason, preparationState: state, receivedCents: booking.receivedCents,
          chargeCents, paymentDecision: paymentDecision({ booking, refund, chargeCents, receivedCents }), notes, operator,
          now: context.timestamp(),
        });
        return reply(id);
      });
    },

    /** Operational only: a finished event may still be unpaid. */
    complete({ id, version }) {
      return context.write(() => {
        const booking = requireBooking(id);
        requireVersion(booking, version);
        if (booking.status !== CONFIRMED) throw invalidState(`Booking ${booking.ref} is ${booking.status}.`);
        const blockers = completionBlockers(booking);
        if (blockers.length > 0) throw invalidState(`The booking cannot be completed yet. ${blockers.join(' ')}`, { blockers });
        moveTo(booking, COMPLETED, { column: 'completed_at', action: 'booking.completed', summary: 'Marked the booking as completed' });
        return reply(id);
      });
    },

    reopen({ id, version, reason }) {
      return context.write(() => {
        const booking = requireBooking(id);
        requireVersion(booking, version);
        if (booking.status !== COMPLETED) throw invalidState('Only a completed booking can be opened again.');
        moveTo(booking, CONFIRMED, { column: 'reopened', action: 'booking.reopened', reason, summary: 'Opened the booking again' });
        return reply(id);
      });
    },

    /** Events, send-outs and collections in a period, one entry for each. */
    calendar({ from, to }) {
      const inside = (date) => date !== null && date >= from && date <= to;
      return bookings.between({ from, to }).flatMap((booking) => {
        const entry = (kind, date, done) => ({
          kind, date, done, bookingId: booking.id, ref: booking.ref, eventName: booking.eventName, eventDate: booking.eventDate,
          time: kind === 'event' ? booking.requiredTime : null, venue: booking.venue,
          customerName: booking.customerName, customerPhone: booking.customerPhone,
          status: booking.displayStatus, isOverdue: kind === 'collect' && booking.isOverdue,
          hasCatering: booking.hasCatering, hasRental: booking.hasRental,
          units: kind === 'collect' ? booking.outQty : booking.remainingQty,
        });
        const entries = [];
        if (booking.status !== CANCELLED && inside(booking.eventDate)) {
          entries.push(entry('event', booking.eventDate, booking.status === COMPLETED));
        }
        if (booking.hasRental && booking.status !== CANCELLED && inside(booking.dispatchDate)) {
          entries.push(entry('dispatch', booking.dispatchDate, booking.status !== DRAFT && booking.remainingQty === 0));
        }
        if (booking.hasRental && inside(booking.returnDate)) {
          entries.push(entry('collect', booking.returnDate, booking.status !== DRAFT && booking.outQty === 0 && booking.remainingQty === 0));
        }
        return entries;
      }).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
    },
  };
  return service;
}

function stockStatus(draft, checked, items) {
  if (draft.rentals.length === 0) return 'not_needed';
  if (!checked) return 'not_checked';
  return items.some((item) => item.shortQty > 0) ? 'short' : 'enough';
}

function paymentDecision({ booking, refund, chargeCents, receivedCents }) {
  if (booking.receivedCents <= 0) return 'none';
  if (refund) return 'refunded';
  return receivedCents > chargeCents ? 'refund_later' : 'kept';
}
