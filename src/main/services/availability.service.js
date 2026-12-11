import { addDays } from '../../shared/dates.js';
import { assessRequest, availabilityFor, findConflicts } from '../domain/availability.js';
import { createItemRepository } from '../repositories/items.repo.js';

/** Loads stock and commitments for the availability engine. No other code asks these questions. */
export function createAvailabilityService(context) {
  const items = createItemRepository(context);

  function groupByItem(rows) {
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.item_id)) groups.set(row.item_id, []);
      groups.get(row.item_id).push({
        bookingId: row.booking_id, from: row.from, to: row.to, out: row.out, missing: row.missing, remaining: row.remaining,
      });
    }
    return groups;
  }

  function withContacts(holders) {
    const contacts = items.bookingContacts(holders.map((holder) => holder.bookingId));
    return holders.map((holder) => ({ ...contacts.get(holder.bookingId), quantity: holder.quantity }));
  }

  const service = {
    /** Adds `availableQty` for the period to item records, using one query for all of them. */
    annotate(records, { from, to, excludeBookingId = 0 } = {}) {
      const today = context.today();
      const groups = groupByItem(items.commitments(today));
      return records.map((item) => {
        // An edited booking's own units stay in the pool and leave the demand.
        const commitments = groups.get(item.id) ?? [];
        const own = commitments.filter((entry) => entry.bookingId === excludeBookingId);
        const ownOut = own.reduce((total, entry) => total + entry.out, 0);
        const result = availabilityFor({
          onHand: item.onHandQty + ownOut,
          commitments: commitments.filter((entry) => entry.bookingId !== excludeBookingId),
          from: from ?? today,
          to: to ?? today,
          today,
        });
        return { ...item, availableQty: result.available, committedQty: result.peak, peakDate: result.peakDate };
      });
    },

    /**
     * Compares what a booking needs with what is left, item by item. Lines for the same
     * item are added together first. Returns one entry per item, short or not.
     *
     * @param {{bookingId?: number, from: string, to: string,
     *          needs: Map<number, {out: number, remaining: number}>}} request
     */
    assess({ bookingId = 0, from, to, needs }) {
      const today = context.today();
      return [...needs].map(([itemId, need]) => {
        const item = items.find(itemId);
        const others = (groupByItem(items.commitmentsOf(itemId, today)).get(itemId) ?? [])
          .filter((entry) => entry.bookingId !== bookingId);
        const result = assessRequest({
          onHand: item.onHandQty, others, own: { from, to, out: need.out, remaining: need.remaining }, today,
        });
        return {
          itemId,
          code: item.code,
          nameEn: item.nameEn,
          nameSi: item.nameSi,
          checked: result.checked,
          ownedQty: item.ownedQty,
          damagedQty: item.damagedQty,
          usableQty: result.pool,
          committedQty: result.committed,
          availableQty: result.available,
          requestedQty: result.requested,
          shortQty: result.short,
          peakDate: result.peakDate,
          holders: result.short > 0 ? withContacts(result.holders) : [],
        };
      });
    },

    /**
     * Other confirmed bookings that should have had this item sent by today and still wait for
     * some. Sending them is a physical question, so a trip that leaves too few is only warned about.
     */
    waitingToday(itemId, { bookingId }) {
      const today = context.today();
      const waiting = (groupByItem(items.commitmentsOf(itemId, today)).get(itemId) ?? [])
        .filter((entry) => entry.bookingId !== bookingId && entry.remaining > 0 && entry.from <= today)
        .map((entry) => ({ bookingId: entry.bookingId, quantity: entry.remaining }));
      return waiting.length === 0 ? [] : withContacts(waiting);
    },

    /** Units free on each day, for the item page. */
    timeline(itemId, { from = context.today(), days = 42 } = {}) {
      const today = context.today();
      const item = items.find(itemId);
      const commitments = groupByItem(items.commitmentsOf(itemId, today)).get(itemId) ?? [];
      return Array.from({ length: days }, (_, index) => {
        const date = addDays(from, index);
        const result = availabilityFor({ onHand: item.onHandQty, commitments, from: date, to: date, today });
        return { date, availableQty: result.available, committedQty: result.peak, usableQty: result.pool };
      });
    },

    /**
     * Every period, from today, in which confirmed bookings need more than there is.
     * Accepted overrides stay here until the shortage is really gone.
     */
    conflicts({ itemId = null } = {}) {
      const today = context.today();
      const groups = groupByItem(itemId ? items.commitmentsOf(itemId, today) : items.commitments(today));
      const conflicts = [];
      for (const [id, commitments] of groups) {
        const item = items.find(id);
        for (const conflict of findConflicts({ onHand: item.onHandQty, commitments, today })) {
          const overridden = items.overriddenBookings(id);
          conflicts.push({
            itemId: id,
            code: item.code,
            nameEn: item.nameEn,
            nameSi: item.nameSi,
            from: conflict.from,
            to: conflict.to,
            peakDate: conflict.peakDate,
            usableQty: conflict.pool,
            neededQty: conflict.demand,
            shortQty: conflict.short,
            bookings: withContacts(conflict.holders)
              .map((booking) => ({ ...booking, overrideAccepted: overridden.has(booking.bookingId) })),
          });
        }
      }
      return conflicts.sort((a, b) => a.from.localeCompare(b.from) || b.shortQty - a.shortQty);
    },
  };
  return service;
}
