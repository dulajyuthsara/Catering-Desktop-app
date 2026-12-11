import { businessDate, byId, id, nothing, paging, reason, requestId, search, strict, z } from './fields.js';

/** Proves that staff issue exactly what the preview showed them. */
const fingerprint = z.string().regex(/^[0-9a-f]{64}$/);

export function registerInvoices({ define }, { invoices }) {
  define('invoices:list', strict({
    ...paging, search,
    view: z.enum(['issued', 'void', 'all']).default('all'),
    from: businessDate.optional(), to: businessDate.optional(), customerId: id.optional(),
  }), (input) => invoices.list(input));
  define('invoices:counts', nothing, () => invoices.counts());
  define('invoices:get', byId, ({ id: invoiceId }) => invoices.get(invoiceId));
  define('invoices:preview', strict({ bookingId: id, replacesId: id.optional(), supplementsId: id.optional() })
    .refine((value) => !(value.replacesId && value.supplementsId), 'Choose one invoice'), (input) => invoices.preview(input));
  define('invoices:issue', strict({ requestId, bookingId: id, fingerprint }), (input) => invoices.issue(input));
  define('invoices:void', strict({ invoiceId: id, reason: reason('Say why the invoice is void') }), (input) => invoices.void(input));
  define('invoices:revise', strict({ requestId, invoiceId: id, fingerprint, reason: reason('Say what was wrong') }),
    (input) => invoices.revise(input));
  define('invoices:supplement', strict({ requestId, invoiceId: id, fingerprint }), (input) => invoices.supplement(input));
}
