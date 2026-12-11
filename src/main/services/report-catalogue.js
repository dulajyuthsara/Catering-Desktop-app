import { PAYMENT_METHODS, STATUS_LABELS } from '../../shared/constants.js';
import { addMonths, daysBetween, formatMonth, monthEnd, monthOf, monthStart } from '../../shared/dates.js';
import { sumCents } from '../../shared/money.js';
import { estimate } from '../domain/pricing.js';

/**
 * Every report, defined once for the screen, Excel and PDF, so the three cannot disagree.
 *
 * A column has a `type` that decides alignment and number format: text, name (English and
 * Sinhala), date, month, number, money or percent. `total: true` adds a sum over all rows.
 * `run` returns rows, or sections with a title and rows, and may add notes or its own totals.
 */

const text = (key, label, extra = {}) => ({ key, label, type: 'text', ...extra });
const date = (key, label) => ({ key, label, type: 'date' });
const number = (key, label, total = true) => ({ key, label, type: 'number', total });
const money = (key, label, total = true) => ({ key, label, type: 'money', total });
const name = (key, label) => ({ key, label, type: 'name' });

const PERIOD = ['from', 'to'];
const CASH_NOTE = 'Counted on the day the money moved. This is not an audited profit and loss statement.';
const ESTIMATE_NOTE = 'Estimated from the food costs on each booking, before any discount. It is not an expense and not actual profit.';

const ENTRY_TYPES = {
  payment: 'Payment', payment_reversal: 'Payment reversed', refund: 'Refund', refund_reversal: 'Refund reversed',
  expense: 'Expense', expense_reversal: 'Expense reversed',
};
const methodOf = (row) => PAYMENT_METHODS[row.method];
const referenceOf = (row) => (row.chequeNumber ? `Cheque ${row.chequeNumber}, ${row.chequeBank}` : row.reference);
const nameOf = (row) => ({ en: row.nameEn, si: row.nameSi });
const categoryOf = (row) => row.categoryNameEn || row.categoryNameSi;
const label = (kind, status) => STATUS_LABELS[kind][status].text;

/** Every month from the first to the last, also those in which nothing happened. */
export function monthsBetween(from, to) {
  const months = [];
  for (let month = monthOf(from); month <= monthOf(to); month = addMonths(month, 1)) months.push(month);
  return months;
}

/** PC-18: an unpaid past event is a debt, and an unpaid future one usually is not yet. */
function splitByEvent(rows, today) {
  return [
    { title: 'Past events', rows: rows.filter((row) => row.eventDate < today) },
    { title: 'Upcoming events', rows: rows.filter((row) => row.eventDate >= today) },
  ].filter((section) => section.rows.length > 0);
}

const byEventDate = (a, b) => a.eventDate.localeCompare(b.eventDate) || a.bookingId - b.bookingId;

export function createReportCatalogue(context, services, repo) {
  /** One row for each month. Net cash result = received - refunds - expenses. */
  function cashMonths({ from, to }) {
    const found = new Map(repo.cashByMonth({ from, to }).map((row) => [row.month, row]));
    return monthsBetween(from, to).map((month) => {
      const { receivedCents = 0, refundedCents = 0, expensesCents = 0 } = found.get(month) ?? {};
      return { month, receivedCents, refundedCents, expensesCents, netCents: receivedCents - refundedCents - expensesCents };
    });
  }

  const cashColumns = [
    { key: 'month', label: 'Month', type: 'month' }, money('receivedCents', 'Payments received'), money('refundedCents', 'Refunds paid'),
    money('expensesCents', 'Expenses paid'), money('netCents', 'Net cash result'),
  ];

  const owingColumns = [
    text('customerName', 'Customer'), text('customerPhone', 'Phone'), text('ref', 'Booking', { link: 'booking' }), date('eventDate', 'Event date'),
    money('billableCents', 'Total'), money('receivedCents', 'Received'), money('outstandingCents', 'Customer owes'),
    { ...number('daysSince', 'Days since event', false) },
  ];
  const runOwing = (filters) => {
    const today = context.today();
    const rows = repo.owing(filters).sort(byEventDate)
      .map((row) => ({ ...row, daysSince: row.eventDate < today ? daysBetween(row.eventDate, today) : null }));
    return { sections: splitByEvent(rows, today), notes: ['Balances as they are now, whatever the period.'] };
  };

  const entryColumns = (amountLabel) => [
    date('entryDate', 'Date'), text('ref', 'No.'), text('bookingRef', 'Booking', { link: 'booking' }), text('customerName', 'Customer'),
    text('methodText', 'Method'), text('referenceText', 'Reference'), text('typeText', 'Type'), money('signedCents', amountLabel),
  ];
  const withTexts = (row) => ({ ...row, methodText: methodOf(row), referenceText: referenceOf(row), typeText: ENTRY_TYPES[row.type] });

  const definitions = [
    // --- Accounting ------------------------------------------------------------------
    {
      key: 'income-ledger', group: 'accounting', title: 'Income ledger', description: 'Every payment received, and payments that were reversed',
      filters: [...PERIOD, 'search', 'method', 'customerId'], columns: entryColumns('Amount'),
      run: (filters) => ({ rows: repo.incomeEntries(filters).map(withTexts), notes: ['Refunds are listed in Refunds and reversals.'] }),
    },
    {
      key: 'expense-ledger', group: 'accounting', title: 'Expense ledger', description: 'Every expense paid, and expenses that were reversed',
      filters: [...PERIOD, 'search', 'method', 'expenseCategoryId'],
      columns: [
        date('entryDate', 'Date'), text('ref', 'No.'), text('categoryName', 'Category'), text('description', 'Description'), text('methodText', 'Method'),
        text('reference', 'Reference'), text('statusText', 'Status'), money('signedCents', 'Amount'),
      ],
      run: ({ expenseCategoryId, ...filters }) => ({
        rows: repo.expenseEntries({ ...filters, categoryId: expenseCategoryId }).map((row) => ({ ...row, methodText: methodOf(row), statusText: expenseStatus(row) })),
      }),
    },
    {
      key: 'cash-book', group: 'accounting', title: 'Cash book', description: 'Cash in, cash out and the balance after each entry',
      filters: PERIOD,
      columns: [
        date('entryDate', 'Date'), text('ref', 'No.'), text('description', 'Description'),
        money('inCents', 'Cash in'), money('outCents', 'Cash out'), money('balanceCents', 'Balance', false),
      ],
      run({ from, to }) {
        const openingCents = repo.cashBefore({ from });
        let balanceCents = openingCents;
        const entries = repo.cashEntries({ from, to }).map((entry) => {
          balanceCents += entry.signedCents;
          const description = [ENTRY_TYPES[entry.kind], entry.detail, entry.referenceText].filter(Boolean).join(', ');
          return {
            entryDate: entry.entryDate, ref: entry.ref, description, balanceCents,
            inCents: entry.signedCents > 0 ? entry.signedCents : null, outCents: entry.signedCents < 0 ? -entry.signedCents : null,
          };
        });
        const line = (entryDate, description, cents) => (
          { entryDate, ref: '', description, inCents: null, outCents: null, balanceCents: cents, isSummary: true });
        return {
          rows: [line(from, 'Opening balance', openingCents), ...entries, line(to, 'Closing balance', balanceCents)],
          entryCount: entries.length,
          openingCents,
          closingCents: balanceCents,
          notes: ['Cash entries only. Bank transfers and cheques are not in the cash box.', 'The balance counts what is recorded in this program. Cash that was there before is not included.'],
        };
      },
    },
    {
      key: 'customers-owe', group: 'accounting', title: 'Customers owe', description: 'Bookings that are not paid in full',
      filters: ['customerId'], columns: owingColumns, run: runOwing,
    },
    {
      key: 'refunds-and-reversals', group: 'accounting', title: 'Refunds and reversals', description: 'Money returned, and entries that were cancelled, with the reason',
      filters: [...PERIOD, 'search', 'customerId'],
      columns: [...entryColumns('Effect on cash'), text('reversesRef', 'Reverses'), text('reason', 'Reason')],
      run: (filters) => ({ rows: repo.correctionEntries(filters).map(withTexts) }),
    },

    // --- Reports ---------------------------------------------------------------------
    {
      key: 'monthly-income', group: 'reports', title: 'Monthly income', description: 'Payments received per month, by method', byMonth: true,
      filters: PERIOD,
      columns: [
        { key: 'month', label: 'Month', type: 'month' }, ...Object.entries(PAYMENT_METHODS).map(([key, method]) => money(key, method)),
        money('receivedCents', 'Payments received'), money('refundedCents', 'Refunds paid'),
      ],
      run({ from, to }) {
        const rows = new Map(monthsBetween(from, to).map((month) => [month, {
          month, ...Object.fromEntries(Object.keys(PAYMENT_METHODS).map((method) => [method, 0])), receivedCents: 0, refundedCents: 0,
        }]));
        for (const entry of repo.incomeByMonthAndMethod({ from, to })) {
          const row = rows.get(entry.month);
          row[entry.method] += entry.receivedCents;
          row.receivedCents += entry.receivedCents;
          row.refundedCents += entry.refundedCents;
        }
        return { rows: [...rows.values()], notes: [CASH_NOTE] };
      },
    },
    {
      key: 'monthly-expenses', group: 'reports', title: 'Monthly expenses', description: 'Expenses paid per month, by category', byMonth: true,
      filters: [...PERIOD, 'expenseCategoryId'],
      columns: [text('categoryName', 'Category'), number('entryCount', 'Expenses'), money('amountCents', 'Amount')],
      run({ expenseCategoryId, ...period }) {
        const rows = repo.expensesByMonthAndCategory({ ...period, categoryId: expenseCategoryId });
        const months = [...new Set(rows.map((row) => row.month))];
        return { sections: months.map((month) => ({ title: formatMonth(month), rows: rows.filter((row) => row.month === month) })), notes: [CASH_NOTE] };
      },
    },
    {
      key: 'monthly-net-cash', group: 'reports', title: 'Monthly net cash', description: 'Payments received, less refunds and expenses', byMonth: true,
      filters: PERIOD, columns: cashColumns, run: (filters) => ({ rows: cashMonths(filters), notes: [CASH_NOTE] }),
    },
    {
      key: 'outstanding-payments', group: 'reports', title: 'Outstanding payments', description: 'Bookings that are not paid in full, by event date',
      filters: [...PERIOD, 'customerId'], anyPeriod: true, columns: owingColumns, run: runOwing,
    },
    {
      key: 'customer-balances', group: 'reports', title: 'Customer balances', description: 'What each customer was charged, paid and owes',
      filters: ['customerId'],
      columns: [
        text('ref', 'No.'), text('customerName', 'Customer'), text('customerPhone', 'Phone'), number('bookingCount', 'Bookings'),
        money('billableCents', 'Charged'), money('receivedCents', 'Received'), money('owedCents', 'Customer owes'), money('creditCents', 'In credit'),
      ],
      run: (filters) => ({ rows: repo.customerBalances(filters), notes: ['Credit on one booking does not reduce what is owed for another.'] }),
    },
    {
      key: 'bookings', group: 'reports', title: 'Bookings', description: 'Bookings by event date, with their value and balance',
      filters: [...PERIOD, 'customerId', 'bookingStatus', 'paymentStatus'],
      columns: [
        text('ref', 'Booking', { link: 'booking' }), date('eventDate', 'Event date'), text('customerName', 'Customer'), text('eventName', 'Event'),
        text('statusText', 'Status'), money('cateringTotalCents', 'Food'), money('rentalTotalCents', 'Equipment'), money('otherCents', 'Other'), money('laterCents', 'Later changes'),
        money('billableCents', 'Charged'), money('receivedCents', 'Received'), money('outstandingCents', 'Balance'), text('paymentText', 'Payment'),
      ],
      run: (filters) => ({
        rows: repo.bookings(filters).map((row) => ({
          ...row, statusText: label('booking', row.displayStatus), paymentText: row.displayStatus === 'draft' ? '' : label('payment', row.paymentStatus),
        })),
        notes: [
          'Food, Equipment, Other and Later changes add up to Charged. Other is transport and extra charges, less the discount. Later changes are replacement and cancellation charges, less credits.',
          'The price of a draft or a cancelled booking is not charged, so Later changes takes it off again. A minus balance is credit for the customer.',
        ],
      }),
    },
    {
      key: 'equipment-rented', group: 'reports', title: 'Equipment rented', description: 'How much each item was booked, by event date',
      filters: [...PERIOD, 'itemCategoryId', 'itemId'],
      columns: [
        text('code', 'Code'), name('item', 'Item'), text('category', 'Category'), number('bookingCount', 'Bookings', false), number('bookedQty', 'Units booked'),
        number('setQty', 'Units in sets'), number('dispatchedQty', 'Units sent'), money('rentCents', 'Rent agreed'),
      ],
      run: ({ itemCategoryId, ...filters }) => ({
        rows: repo.equipmentRented({ ...filters, categoryId: itemCategoryId }).map((row) => ({ ...row, item: nameOf(row), category: categoryOf(row) })),
        notes: [
          'Confirmed and completed bookings. Rent agreed is before any discount, and is not money received.',
          // ADR 0011: a set has one price for all its items, so it is not split over them.
          'Units booked counts the units in equipment sets too. Rent agreed is only for units rented one by one; a set is paid at its own price.',
        ],
      }),
    },
    {
      key: 'available-stock', group: 'reports', title: 'Available stock', description: 'Units that can still be promised for the whole period', looksAhead: true,
      filters: [...PERIOD, 'itemCategoryId', 'itemId'],
      columns: [
        text('code', 'Code'), name('item', 'Item'), text('category', 'Category'), number('ownedQty', 'Owned'), number('onHandQty', 'In the store now'),
        number('outQty', 'Out now'), number('damagedQty', 'Damaged'), number('committedQty', 'Most needed on one day', false), number('availableQty', 'Available', false),
      ],
      run: ({ from, to, itemCategoryId, itemId }) => ({
        rows: services.items.withAvailability({ from, to, categoryId: itemCategoryId ?? null })
          .filter((row) => !itemId || row.id === itemId).map((row) => ({ ...row, item: nameOf(row), category: categoryOf(row) })),
        notes: ['Below zero means that confirmed bookings need more than there is.'],
      }),
    },
    {
      key: 'overdue-returns', group: 'reports', title: 'Overdue returns', description: 'Equipment that should be back by now',
      filters: ['customerId'],
      columns: [
        text('ref', 'Booking', { link: 'booking' }), text('customerName', 'Customer'), text('customerPhone', 'Phone'), date('returnDate', 'Due back'),
        number('daysLate', 'Days late', false), text('itemCode', 'Code'), name('item', 'Item'), number('outQty', 'Units out'),
      ],
      run: (filters) => ({
        rows: repo.overdueLines(filters).map((row) => ({ ...row, item: nameOf(row), daysLate: daysBetween(row.returnDate, context.today()) })),
      }),
    },
    {
      key: 'damaged-and-lost', group: 'reports', title: 'Damaged and lost equipment', description: 'Units that came back damaged or were confirmed lost',
      filters: [...PERIOD, 'customerId', 'itemId'],
      columns: [
        date('reportedOn', 'Date'), text('ref', 'No.'), text('bookingRef', 'Booking', { link: 'booking' }), text('customerName', 'Customer'),
        text('itemCode', 'Code'), name('item', 'Item'), text('typeText', 'Type'), number('quantity', 'Units'), text('outcome', 'Since then'),
        text('chargeText', 'Charge'), money('chargedCents', 'Charged'),
      ],
      run: (filters) => ({
        rows: repo.incidents(filters).map((row) => ({
          ...row, item: nameOf(row), typeText: label('loss', row.type), chargeText: label('charge', row.chargeStatus), outcome: outcomeOf(row),
        })),
        notes: ['Charged is what remains after credits for units that were found.'],
      }),
    },
    {
      key: 'menu-profit', group: 'reports', title: 'Menu costing and estimated profit', description: 'Estimated food cost and profit, by event date', isEstimate: true,
      filters: [...PERIOD, 'customerId'],
      columns: [
        date('eventDate', 'Event date'), text('ref', 'Booking', { link: 'booking' }), text('customerName', 'Customer'), number('plates', 'Plates'),
        money('cateringTotalCents', 'Food price'), money('costCents', 'Estimated cost'), money('profitCents', 'Estimated profit'),
        { key: 'marginPercent', label: 'Margin', type: 'percent' }, text('missingText', 'Missing costs'),
      ],
      run(filters) {
        const rows = repo.foodEstimates(filters).map((row) => {
          const complete = row.missingCosts === 0;
          return {
            ...row, ...estimate(row.cateringTotalCents, row.costCents, complete), costCents: complete ? row.costCents : null,
            missingText: complete ? '' : `${row.missingCosts} without a cost`,
          };
        });
        const known = rows.filter((row) => row.costsComplete);
        const left = rows.length - known.length;
        const sum = (key) => sumCents(known.map((row) => row[key]));
        return {
          rows,
          // Price, cost and profit are added over the same bookings, so the three agree.
          totals: {
            plates: known.reduce((total, row) => total + row.plates, 0), cateringTotalCents: sum('cateringTotalCents'), costCents: sum('costCents'),
            profitCents: sum('profitCents'), marginPercent: estimate(sum('cateringTotalCents'), sum('costCents')).marginPercent,
          },
          notes: [ESTIMATE_NOTE, ...(left > 0 ? [`The total leaves out ${left} of ${rows.length} bookings, because a food cost is missing.`] : [])],
        };
      },
    },
    {
      key: 'payment-methods', group: 'reports', title: 'Payment methods', description: 'How customers paid',
      filters: PERIOD,
      columns: [
        text('methodText', 'Method'), number('paymentCount', 'Payments'), money('receivedCents', 'Received'), money('refundedCents', 'Refunded'), money('netCents', 'Net'),
      ],
      run(filters) {
        const found = new Map(repo.byMethod(filters).map((row) => [row.method, row]));
        return {
          rows: Object.entries(PAYMENT_METHODS).map(([method, methodText]) => {
            const { paymentCount = 0, receivedCents = 0, refundedCents = 0 } = found.get(method) ?? {};
            return { methodText, paymentCount, receivedCents, refundedCents, netCents: receivedCents - refundedCents };
          }),
          notes: [CASH_NOTE],
        };
      },
    },
  ];

  return {
    definitions: new Map(definitions.map((definition) => [definition.key, definition])),
    cashMonths,

    /** The first accounting tab: one month in words, cash and other figures kept apart. */
    monthlySummary(month) {
      const period = { from: monthStart(month), to: monthEnd(month) };
      const [cash] = cashMonths(period);
      const food = repo.foodEstimates(period);
      const known = food.filter((row) => row.missingCosts === 0);
      return {
        month,
        cash,
        invoiced: repo.invoicedBetween(period),
        foodEstimate: {
          ...estimate(sumCents(known.map((row) => row.cateringTotalCents)), sumCents(known.map((row) => row.costCents))),
          bookingCount: food.length, leftOut: food.length - known.length,
        },
        months: cashMonths({ from: monthStart(addMonths(month, -11)), to: period.to }),
        notes: [CASH_NOTE, ESTIMATE_NOTE],
      };
    },
  };
}

function expenseStatus(row) {
  if (row.type === 'reversal') return `Reverses ${row.reversesRef}`;
  if (row.reversedByRef) return 'Reversed';
  return row.replacesId ? 'Correction' : 'Recorded';
}

function outcomeOf(row) {
  return [[row.recoveredQty, 'found'], [row.repairedQty, 'repaired'], [row.writtenOffQty, 'thrown away']]
    .filter(([quantity]) => quantity > 0).map(([quantity, word]) => `${quantity} ${word}`).join(', ');
}
