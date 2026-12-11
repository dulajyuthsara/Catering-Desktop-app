/** Invoices: the list, one invoice, and the preview before issuing (SCREENS 17). */
import { mountInvoice } from './detail.js';
import { mountInvoices } from './list.js';
import { mountPreview } from './preview.js';

export const routes = [
  { path: '/invoices', title: 'Invoices', mount: mountInvoices },
  { path: '/invoices/preview/:bookingId', title: 'Invoice preview', mount: mountPreview },
  { path: '/invoices/:id', title: 'Invoice', mount: mountInvoice },
];
