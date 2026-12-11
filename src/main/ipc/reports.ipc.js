import { STATUS_LABELS } from '../../shared/constants.js';
import { businessDate, id, month, nothing, paymentMethod, search, strict, z } from './fields.js';

/** More rows than this are for Excel, not for reading on a screen. */
const SCREEN_ROWS = 500;

const report = {
  key: z.string().regex(/^[a-z-]{3,40}$/),
  filters: strict({
    from: businessDate.optional(), to: businessDate.optional(), search: search.optional(), method: paymentMethod.optional(),
    customerId: id.optional(), itemId: id.optional(), itemCategoryId: id.optional(), expenseCategoryId: id.optional(),
    bookingStatus: z.enum(Object.keys(STATUS_LABELS.booking)).optional(), paymentStatus: z.enum(Object.keys(STATUS_LABELS.payment)).optional(),
  }).default({}),
};

export function registerReports({ define }, services) {
  const { reports } = services;
  define('reports:list', nothing, () => reports.list());
  define('reports:run', strict(report), (input) => reports.run({ ...input, limit: SCREEN_ROWS }));
  // `desktop` is attached after the services are made, so it is looked up here.
  define('reports:saveExcel', strict(report), (input) => {
    const { fileName, make } = reports.excel(input);
    return services.desktop.saveFile({ title: 'Save the report', name: 'Excel workbook', fileName, extension: 'xlsx', make });
  });
  define('reports:monthlySummary', strict({ month: month.optional() }).default({}), (input) => reports.monthlySummary(input));
}
