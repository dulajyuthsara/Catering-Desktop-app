/**
 * Trips so far, kept closed because staff mostly add a new one. The dispatch note shows what was recorded (RL-06).
 */
import { h } from '../../lib/dom.js';
import { tripList } from '../bookings/detail-tabs.js';
import { openNoteDialog } from '../invoices/document.js';

export function tripSection({ kind, data }) {
  const isReturn = kind === 'return';
  const trips = isReturn ? data.trips.returns : data.trips.dispatches;
  const original = trips.filter((trip) => trip.correctsTripId === null).length;
  return h('details', { class: 'sheet-trips' },
    h('summary', null, `${isReturn ? 'Collections' : 'Trips'} so far (${original})`),
    original === 0 ? h('p', { class: 'panel__note' }, isReturn ? 'Nothing has been collected yet.' : 'Nothing has been sent out yet.')
      : tripList({
        kind: isReturn ? 'return' : 'dispatch', trips, canCorrect: data.actions.correctTrips,
        onPrintNote: (trip) => openNoteDialog(trip.id, trip.ref),
      }));
}
