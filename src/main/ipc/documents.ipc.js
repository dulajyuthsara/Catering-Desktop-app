import { STATUS_LABELS } from '../../shared/constants.js';
import { businessDate, id, paymentMethod, search, strict, z } from './fields.js';

/**
 * What to show, print or save. The page names a record and never sends HTML, a path or a file
 * name (S-02). The report filters equal those in reports.ipc.js: a test compares them.
 */
const source = z.discriminatedUnion('kind', [
  strict({ kind: z.literal('invoice'), id }),
  strict({ kind: z.literal('invoice_preview'), bookingId: id, replacesId: id.optional(), supplementsId: id.optional() })
    .refine((value) => !(value.replacesId && value.supplementsId), 'Choose one invoice'),
  strict({ kind: z.literal('quotation'), bookingId: id }),
  strict({ kind: z.literal('dispatch_note'), tripId: id }),
  strict({
    kind: z.literal('report'),
    key: z.string().regex(/^[a-z-]{3,40}$/),
    filters: strict({
      from: businessDate.optional(), to: businessDate.optional(), search: search.optional(), method: paymentMethod.optional(),
      customerId: id.optional(), itemId: id.optional(), itemCategoryId: id.optional(), expenseCategoryId: id.optional(),
      bookingStatus: z.enum(Object.keys(STATUS_LABELS.booking)).optional(), paymentStatus: z.enum(Object.keys(STATUS_LABELS.payment)).optional(),
    }).default({}),
  }),
]);

/** `desktop` is attached after the services are made, so each handler looks it up. */
export function registerDocuments({ define }, services) {
  define('documents:preview', source, (input) => services.desktop.previewDocument(input));
  define('documents:savePdf', source, (input) => services.desktop.savePdf(input));
  define('documents:print', source, (input) => services.desktop.printDocument(input));
}
