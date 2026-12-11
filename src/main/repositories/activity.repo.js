import { addDays, startOfDay } from '../../shared/dates.js';
import { likePattern } from '../../shared/text.js';
import { listPage } from './query.js';

/** The filter "What". Action names are constants in the services. */
export const ACTIVITY_AREAS = Object.freeze({
  bookings: ['booking.%'],
  customers: ['customer.%'],
  catalogue: ['item.%', 'stock.%', 'category.%', 'menu\\_item.%', 'menu\\_template.%'],
  trips: ['rental.%', 'loss.%'],
  money: ['payment.%', 'refund.%', 'credit.%', 'charge.%', 'expense.%'],
  invoices: ['invoice.%'],
  backup: ['backup.%', 'system.%'],
  settings: ['settings.%', 'operator.%'],
});

/** Entries that changed or overruled something already agreed or recorded. */
const CORRECTIONS = [
  'booking.shortage\\_accepted', 'booking.cancelled', 'booking.reopened', '%.reversed', '%\\_corrected', 'expense.corrected',
  'credit.posted', 'invoice.voided', 'loss.waived', 'loss.recovered', 'stock.count\\_%', 'system.restored',
];

const anyOf = (patterns) => patterns.map((pattern) => `action LIKE '${pattern}' ESCAPE '\\'`).join(' OR ');
const plain = (column) => `replace(replace(${column}, char(8205), ''), char(8204), '')`;

export function createActivityRepository(context) {
  return {
    list({ search = '', from, to, operator, area, correctionsOnly = false, ...filter }) {
      return listPage(context, {
        select: `id, action, entity_type, entity_id, entity_ref, summary, before_json, after_json, reason, operator, workstation, created_at`,
        from: 'activity_logs',
        conditions: [
          // Dates are Colombo days, and the log keeps UTC times (S-11).
          [Boolean(from), 'created_at >= :start', { start: from && startOfDay(from) }],
          [Boolean(to), 'created_at < :end', { end: to && startOfDay(addDays(to, 1)) }],
          [Boolean(operator), 'operator = :operator', { operator }],
          [Boolean(area), area ? anyOf(ACTIVITY_AREAS[area]) : ''],
          [correctionsOnly, anyOf(CORRECTIONS)],
          [search !== '', `${plain('summary')} LIKE :term ESCAPE '\\' OR ${plain('reason')} LIKE :term ESCAPE '\\'
             OR entity_ref LIKE :term ESCAPE '\\'`, { term: likePattern(search) }],
        ],
        order: 'ORDER BY id DESC',
        filter,
      });
    },

    operators: () => context.sql('SELECT DISTINCT operator FROM activity_logs ORDER BY operator COLLATE NOCASE').all()
      .map((row) => row.operator),
  };
}
