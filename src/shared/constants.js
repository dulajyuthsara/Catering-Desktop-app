/** Fixed vocabularies shared by the main process and the interface. */

export const APP_NAME = 'Lakshitha Catering';
export const DEVELOPER = 'TriVista Labs';

/** One rule for the main process and every screen that asks for a new password. */
export const MIN_PASSWORD_LENGTH = 6;

/** Commercial status, stored on the booking. */
export const BOOKING_STATUS = Object.freeze({
  DRAFT: 'draft',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

/** Q22: exactly these three. */
export const PAYMENT_METHODS = Object.freeze({
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  cheque: 'Cheque',
});

/**
 * Every label the interface may show for a status. Tone is success, warning,
 * danger, info or neutral. Each dimension stays separate (see the status model).
 */
export const STATUS_LABELS = Object.freeze({
  booking: {
    draft: { text: 'Draft', tone: 'neutral' },
    confirmed: { text: 'Confirmed', tone: 'info' },
    in_progress: { text: 'In progress', tone: 'info' },
    completed: { text: 'Completed', tone: 'success' },
    cancelled: { text: 'Cancelled', tone: 'neutral' },
  },
  catering: {
    not_applicable: { text: 'No food', tone: 'neutral' },
    pending: { text: 'Not started', tone: 'neutral' },
    preparing: { text: 'Preparing', tone: 'warning' },
    served: { text: 'Served', tone: 'success' },
  },
  rental: {
    not_applicable: { text: 'No equipment', tone: 'neutral' },
    not_dispatched: { text: 'Not sent', tone: 'neutral' },
    partly_out: { text: 'Partly sent', tone: 'info' },
    out: { text: 'With customer', tone: 'info' },
    partly_returned: { text: 'Partly collected', tone: 'warning' },
    closed: { text: 'All settled', tone: 'success' },
    overdue: { text: 'Overdue', tone: 'danger' },
  },
  payment: {
    no_charge: { text: 'Nothing to pay', tone: 'neutral' },
    unpaid: { text: 'Unpaid', tone: 'danger' },
    part_paid: { text: 'Part paid', tone: 'warning' },
    paid: { text: 'Paid', tone: 'success' },
    in_credit: { text: 'In credit', tone: 'info' },
  },
  invoice: {
    not_issued: { text: 'Not billed', tone: 'neutral' },
    issued: { text: 'Issued', tone: 'info' },
    outdated: { text: 'Needs revising', tone: 'warning' },
    void: { text: 'Void', tone: 'neutral' },
  },
  loss: {
    missing: { text: 'Missing', tone: 'danger' },
    damaged: { text: 'Damaged', tone: 'warning' },
    lost: { text: 'Lost', tone: 'danger' },
  },
  charge: {
    pending: { text: 'Charge to decide', tone: 'warning' },
    charged: { text: 'Charged', tone: 'info' },
    waived: { text: 'Not charged', tone: 'neutral' },
    not_applicable: { text: 'No charge yet', tone: 'neutral' },
  },
});

/** Stock changes staff may make by hand. Trips and losses post their own movements. */
export const STOCK_ADJUSTMENTS = Object.freeze({
  purchase: { label: 'New stock bought', hint: 'Adds to the units you own' },
  count_increase: { label: 'Count correction: more', hint: 'The shelf has more than the system says' },
  count_decrease: { label: 'Count correction: fewer', hint: 'The shelf has fewer than the system says' },
  damage_in_store: { label: 'Damaged in the store', hint: 'Moves units from ready to damaged' },
  repair: { label: 'Repaired', hint: 'Moves units from damaged back to ready' },
  write_off: { label: 'Damaged units thrown away', hint: 'Removes damaged units from what you own' },
  disposal: { label: 'Sold or given away', hint: 'Removes ready units from what you own' },
});

export const MOVEMENT_LABELS = Object.freeze({
  opening: 'Opening stock',
  purchase: 'New stock bought',
  count_increase: 'Count correction',
  count_decrease: 'Count correction',
  damage_in_store: 'Damaged in the store',
  repair: 'Repaired',
  write_off: 'Damaged units thrown away',
  disposal: 'Sold or given away',
  dispatch: 'Sent out',
  return_good: 'Collected in good condition',
  return_damaged: 'Collected damaged',
  dispatch_correction: 'Send-out corrected',
  return_correction: 'Collection corrected',
  loss: 'Confirmed lost',
  recovery_good: 'Lost unit found, good',
  recovery_damaged: 'Lost unit found, damaged',
});

/** Q23: the nine starting categories. Staff may add, rename and archive them. */
export const DEFAULT_EXPENSE_CATEGORIES = Object.freeze([
  'Raw materials', 'Vegetables', 'Fish', 'Chicken', 'Transport',
  'Staff payments', 'Repairs', 'Electricity', 'Other expenses',
]);

export const LIMITS = Object.freeze({
  name: 160,
  shortText: 120,
  phone: 30,
  email: 160,
  address: 400,
  notes: 2000,
  terms: 4000,
  reason: 400,
  quantity: 1_000_000,
  lines: 200,
  pageSize: 100,
});
