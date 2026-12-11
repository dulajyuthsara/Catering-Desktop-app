/** Send out, collect back, and missing and damaged equipment (SCREENS 10 to 12). */
import { mountDispatchBoard, mountReturnBoard } from './boards.js';
import { mountLosses } from './losses.js';
import { mountSheet } from './sheet.js';

export const routes = [
  { path: '/rentals/dispatch', title: 'Send out', mount: mountDispatchBoard },
  { path: '/rentals/dispatch/:bookingId', title: 'Send out', mount: (ctx) => mountSheet(ctx, 'dispatch') },
  { path: '/rentals/returns', title: 'Collect back', mount: mountReturnBoard },
  { path: '/rentals/returns/:bookingId', title: 'Collect back', mount: (ctx) => mountSheet(ctx, 'return') },
  { path: '/rentals/losses', title: 'Missing & damaged', mount: mountLosses },
];
