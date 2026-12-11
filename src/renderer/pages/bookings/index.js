/** Bookings: list, editor and detail. */
import { mountBookingDetail } from './detail.js';
import { mountBookingEditor } from './editor.js';
import { mountBookingList } from './list.js';

export const routes = [
  { path: '/bookings', title: 'Bookings', mount: mountBookingList },
  { path: '/bookings/new', title: 'New booking', mount: mountBookingEditor },
  { path: '/bookings/:id', title: 'Booking', mount: mountBookingDetail },
  { path: '/bookings/:id/edit', title: 'Edit booking', mount: mountBookingEditor },
];
