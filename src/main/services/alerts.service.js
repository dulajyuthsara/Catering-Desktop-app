import { addDays, formatDate, monthOf } from '../../shared/dates.js';
import { displayName, pluralize } from '../../shared/text.js';
import { createReportRepository } from '../repositories/reports.repo.js';

/**
 * What needs a phone call or a decision (Q12, PC-13). Worked out from the records each time
 * it is asked, so nothing is missed while the computer was off.
 *
 * `key` identifies one reminder. A Windows notification with the same key is shown once.
 * Phone numbers are for the dashboard only: a notification can be read on a locked screen.
 */
export function createAlertService(context, services) {
  const reports = createReportRepository(context);

  function returns(today, { reminderDaysBefore }) {
    return reports.outUntil({ until: addDays(today, reminderDaysBefore) }).map((booking) => {
      const { bookingId, ref, returnDate, customerName, customerPhone, collectQty } = booking;
      const common = { bookingId, phone: customerPhone, route: `bookings/${bookingId}` };
      const units = pluralize(collectQty, 'unit');
      if (returnDate < today) {
        // Once a day, because somebody has to call until it is back.
        return {
          ...common, kind: 'overdue', tone: 'danger', key: `overdue:${bookingId}:${today}`,
          title: `Overdue: ${units} from ${customerName}`, body: `${ref} was due back on ${formatDate(returnDate)}.`,
        };
      }
      const isToday = returnDate === today;
      return {
        ...common, kind: isToday ? 'due_today' : 'due_soon', tone: isToday ? 'warning' : 'info', key: `due:${bookingId}:${returnDate}:${isToday ? 'today' : 'soon'}`,
        title: `${isToday ? 'Collect today' : 'Collect soon'}: ${units} from ${customerName}`,
        body: `${ref} is due back ${isToday ? 'today' : `on ${formatDate(returnDate)}`}.`,
      };
    });
  }

  /** Q13: from the day before the deadline. The date never charges anybody by itself (I-10). */
  const missing = (today) => reports.openMissing({ until: addDays(today, 1) }).map((loss) => {
    const isPast = loss.deadlineOn < today;
    return {
      kind: 'missing', tone: isPast ? 'danger' : 'warning', key: `missing:${loss.id}:${isPast ? 'past' : 'near'}`,
      bookingId: loss.bookingId, phone: loss.customerPhone, route: 'rentals/losses?view=missing',
      title: `Missing: ${loss.openQty} ${displayName(loss)} from ${loss.customerName}`,
      body: `${loss.bookingRef}: return or pay by ${formatDate(loss.deadlineOn)}${isPast ? '. That date has passed.' : '.'}`,
    };
  });

  const conflicts = () => services.availability.conflicts().map((conflict) => ({
    kind: 'conflict', tone: 'danger', key: `conflict:${conflict.itemId}:${conflict.from}:${conflict.to}:${conflict.shortQty}`,
    route: `items/${conflict.itemId}`,
    title: `Short of ${conflict.shortQty} ${displayName(conflict)} on ${formatDate(conflict.peakDate)}`,
    body: `${conflict.neededQty} are needed and ${conflict.usableQty} can be used: ${conflict.bookings.map((booking) => booking.ref).join(', ')}.`,
  }));

  function lowStock(today, { lowStockAlerts }) {
    if (!lowStockAlerts) return [];
    return services.items.lowStock().map((item) => ({
      kind: 'low_stock', tone: 'warning', key: `low:${item.id}:${monthOf(today)}`, route: `items/${item.id}`,
      title: `Low stock: ${displayName(item)}`, body: `${item.availableQty} available today. The warning starts below ${item.lowStockThreshold}.`,
    }));
  }

  /** Says only what the backup engine verified on this computer (S-08). */
  function backup(today) {
    const attention = services.backup?.status().attention;
    if (!attention) return [];
    return [{
      kind: 'backup', tone: attention.level, key: `backup:${attention.code}:${today}`, route: 'backup', title: 'Backup needs attention', body: attention.message,
    }];
  }

  const RANK = { overdue: 0, missing: 1, due_today: 2, conflict: 3, due_soon: 4, low_stock: 5, backup: 6 };

  const service = {
    list: () => context.read(() => {
      const today = context.today();
      const preferences = services.settings.section('preferences');
      // Without a good backup everything else can be lost, so that warning goes first.
      const rank = (alert) => (alert.kind === 'backup' && alert.tone === 'danger' ? -1 : RANK[alert.kind]);
      return [...returns(today, preferences), ...missing(today), ...conflicts(), ...lowStock(today, preferences), ...backup(today)]
        .sort((a, b) => rank(a) - rank(b));
    }),

    /** For Windows. Advice that can wait stays on the dashboard. */
    due: () => service.list()
      .filter((alert) => alert.kind !== 'backup' || alert.tone === 'danger')
      .map(({ key, title, body, route }) => ({ key, title, body, route })),
  };
  return service;
}
