import { addDays, addMonths, monthEnd, monthOf, monthStart } from '../../shared/dates.js';
import { sumCents } from '../../shared/money.js';
import { createReportRepository } from '../repositories/reports.repo.js';
import { monthsBetween } from './report-catalogue.js';

const WEEK = 7;
const OWING_ROWS = 5;
const CATEGORY_BARS = 6;

/**
 * The largest categories, and the rest as one bar. A bar cannot be negative, so a category whose
 * corrections this month take back more than was spent in it is left out. The bars can then add up
 * to more than the month's total, which the panel does not show.
 */
function largestCategories(rows) {
  const sorted = rows.filter((row) => row.amountCents > 0).map(({ categoryName, amountCents }) => ({ categoryName, amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents);
  if (sorted.length <= CATEGORY_BARS + 1) return sorted;
  const rest = sorted.slice(CATEGORY_BARS);
  return [...sorted.slice(0, CATEGORY_BARS), { categoryName: `${rest.length} other categories`, amountCents: sumCents(rest.map((row) => row.amountCents)) }];
}

/** Figures for the first page. Each panel asks for its own, so one problem never empties the page. */
export function createDashboardService(context, services) {
  const reports = createReportRepository(context);

  return {
    summary: () => context.read(() => {
      const today = context.today();
      const month = monthOf(today);
      const [cash] = services.reports.cashMonths({ from: monthStart(month), to: monthEnd(month) });
      return { today, month, ...reports.todayCounts({ until: addDays(today, WEEK) }), ...reports.overdueMissing(), ...reports.receivables(), cash };
    }),

    /** All of them: no other page lists every kind, so a reminder left out here would never be seen. */
    attention: () => ({ rows: services.alerts.list() }),

    /** Today and the next seven days: events, send-outs and collections that are not done. */
    comingUp() {
      const today = context.today();
      return context.read(() => services.bookings.calendar({ from: today, to: addDays(today, WEEK) }))
        .filter((entry) => !entry.done && entry.status !== 'draft');
    },

    owing() {
      const today = context.today();
      return context.read(() => ({
        rows: reports.owing({ limit: OWING_ROWS }).map((row) => ({ ...row, isPast: row.eventDate < today })), ...reports.receivables(),
      }));
    },

    charts: () => context.read(() => {
      const month = monthOf(context.today());
      const period = { from: monthStart(addMonths(month, -11)), to: monthEnd(month) };
      const counts = new Map(reports.bookingsByMonth(period).map((row) => [row.month, row.count]));
      return {
        cash: services.reports.cashMonths(period),
        bookings: monthsBetween(period.from, period.to).map((key) => ({ month: key, count: counts.get(key) ?? 0 })),
        expenses: largestCategories(reports.expensesByMonthAndCategory({ from: monthStart(month), to: period.to })),
        payments: reports.paymentStatuses(),
      };
    }),

    /** Small numbers beside the menu. */
    badges: () => context.read(() => {
      const { dispatchBookings, dueBookings, overdueBookings } = reports.todayCounts({ until: context.today() });
      const { missing, open } = services.rentals.counts().losses;
      return {
        dispatch: dispatchBookings, returns: dueBookings + overdueBookings, overdue: overdueBookings, losses: missing + open,
        backup: services.backup?.status().attention?.level ?? null,
      };
    }),
  };
}
