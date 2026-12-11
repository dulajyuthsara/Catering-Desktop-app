import { STATUS_LABELS, PAYMENT_METHODS } from '../../shared/constants.js';
import { addDays, addMonths, formatDateRange, inclusiveDays, monthEnd, monthOf, monthStart } from '../../shared/dates.js';
import { sumCents } from '../../shared/money.js';
import { displayName } from '../../shared/text.js';
import { buildWorkbook } from '../documents/excel.js';
import { notFound, validationError } from '../domain/errors.js';
import { createReportRepository } from '../repositories/reports.repo.js';
import { createReportCatalogue } from './report-catalogue.js';

const MAX_DAYS = 3_660;

/** Adds up the columns that ask for it. Rows without a value are skipped, never counted as zero. */
function totalsOf(columns, rows) {
  const summed = columns.filter((column) => column.total);
  if (summed.length === 0) return null;
  return Object.fromEntries(summed.map(({ key, type }) => {
    const values = rows.map((row) => row[key]).filter((value) => value !== null && value !== undefined);
    return [key, type === 'money' ? sumCents(values) : values.reduce((total, value) => total + value, 0)];
  }));
}

/** The first rows over all sections. Totals always cover every row. */
function firstRows(sections, limit) {
  let left = limit;
  return sections.map((section) => {
    const rows = section.rows.slice(0, left);
    left -= rows.length;
    return { ...section, rows };
  }).filter((section, index) => section.rows.length > 0 || index === 0);
}

/** Runs one definition for the screen, Excel and PDF (Q25). Nothing here writes to the database. */
export function createReportService(context, services) {
  const catalogue = createReportCatalogue(context, services, createReportRepository(context));

  function requireReport(key) {
    const definition = catalogue.definitions.get(key);
    if (!definition) throw notFound('This report');
    return definition;
  }

  function defaultPeriod({ byMonth, looksAhead, anyPeriod, filters }) {
    const today = context.today();
    if (!filters.includes('from') || anyPeriod) return {};
    if (looksAhead) return { from: today, to: addDays(today, 6) };
    const month = monthOf(today);
    return { from: monthStart(byMonth ? addMonths(month, -11) : month), to: monthEnd(month) };
  }

  function resolveFilters(definition, input) {
    const given = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined && value !== null && value !== ''));
    // Ignoring a filter would show other figures than staff asked for.
    const unknown = Object.keys(given).find((key) => !definition.filters.includes(key));
    if (unknown) throw validationError('This report cannot be filtered that way.', { [unknown]: 'Not used in this report' });
    const filters = { ...defaultPeriod(definition), ...given };
    if (definition.byMonth) Object.assign(filters, { from: monthStart(monthOf(filters.from)), to: monthEnd(monthOf(filters.to)) });
    if (filters.from && filters.to) {
      if (filters.to < filters.from) throw validationError('The last day is before the first day. Change one of them.', { to: 'Before the first day' });
      if (inclusiveDays(filters.from, filters.to) > MAX_DAYS) throw validationError('Choose ten years or fewer.', { from: 'Choose a later day' });
    }
    return filters;
  }

  /** What the figures cover, in words, for the top of a page or sheet. */
  function describeFilters(filters) {
    const { from, to } = filters;
    const name = (record, what) => {
      if (!record) throw notFound(what);
      return displayName(record);
    };
    const entries = [];
    const add = (label, value) => entries.push({ label, value });
    if (from && to) add('Period', formatDateRange(from, to));
    else if (from) add('From', formatDateRange(from, from));
    else if (to) add('Until', formatDateRange(to, to));
    if (filters.customerId) {
      const customer = services.customers.find(filters.customerId);
      if (!customer) throw notFound('This customer');
      add('Customer', customer.name);
    }
    if (filters.itemCategoryId) add('Category', name(services.itemCategories.find(filters.itemCategoryId), 'This category'));
    if (filters.itemId) add('Item', name(services.items.requireForBooking([filters.itemId]).get(filters.itemId), 'This item'));
    if (filters.expenseCategoryId) {
      const category = services.expenseCategories.find(filters.expenseCategoryId);
      if (!category) throw notFound('This category');
      add('Category', category.name);
    }
    if (filters.method) add('Method', PAYMENT_METHODS[filters.method]);
    if (filters.bookingStatus) add('Booking status', STATUS_LABELS.booking[filters.bookingStatus].text);
    if (filters.paymentStatus) add('Payment status', STATUS_LABELS.payment[filters.paymentStatus].text);
    if (filters.search) add('Search', filters.search);
    return entries;
  }

  const service = {
    cashMonths: (period) => catalogue.cashMonths(period),
    monthlySummary: ({ month }) => context.read(() => catalogue.monthlySummary(month ?? monthOf(context.today()))),

    list: () => [...catalogue.definitions.values()].map((definition) => ({
      key: definition.key, group: definition.group, title: definition.title, description: definition.description,
      isEstimate: definition.isEstimate ?? false, byMonth: definition.byMonth ?? false, filters: definition.filters,
      defaults: defaultPeriod(definition),
    })),

    /** Every figure is read at one moment, so the parts of a report agree. */
    run({ key, filters: input = {}, limit = Infinity }) {
      return context.read(() => {
        const definition = requireReport(key);
        const filters = resolveFilters(definition, input);
        const filterLabels = describeFilters(filters);
        const { rows, sections, totals, notes = [], entryCount, ...figures } = definition.run(filters);
        const parts = sections ?? [{ title: null, rows }];
        const everything = parts.flatMap((section) => section.rows);
        const rowCount = entryCount ?? everything.length;
        return {
          ...figures,
          key, title: definition.title, description: definition.description, isEstimate: definition.isEstimate ?? false,
          filters, filterLabels, columns: definition.columns,
          sections: firstRows(parts.map((section) => ({
            ...section, totals: section.title ? totalsOf(definition.columns, section.rows) : null,
          })), limit),
          totals: totals ?? totalsOf(definition.columns, everything),
          notes, rowCount, isShortened: everything.length > limit,
          generatedAt: context.timestamp(),
          businessName: services.settings.section('business').name,
          currencySymbol: services.settings.section('preferences').currencySymbol,
        };
      });
    },

    fileName({ key, filters: { from, to } }, extension) {
      const period = from && to ? `_${from}_to_${to}` : `_${context.today()}`;
      return `${key}${period}.${extension}`;
    },

    /** Read once, before staff are asked where to save it. A wrong filter is refused first. */
    excel(input) {
      const report = service.run(input);
      return { fileName: service.fileName(report, 'xlsx'), make: () => buildWorkbook(report) };
    },
  };
  return service;
}
