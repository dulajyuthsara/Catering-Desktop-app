import { discountLabel, sumCents } from '../../shared/money.js';

/** Raise this when the printed layout changes, and keep the old layout for old invoices. */
export const TEMPLATE_VERSION = 1;

const CHARGE_SECTIONS = { replacement_charge: 'replacement', cancellation_charge: 'cancellation' };

/**
 * Everything printed on an invoice, copied at the moment of issue (F-04). Pure.
 *
 * F-13: the fields are listed one by one. Cost, margin, internal instructions and
 * shortage notes are never copied, so no template can print them by mistake.
 */
export function buildSnapshot({ kind, booking, lines, adjustments, payments, business, currencySymbol, related = null }) {
  if (kind === 'quotation') return quotationSnapshot({ booking, lines: agreedLines(booking, lines), business, currencySymbol });
  const invoiceLines = kind === 'supplementary'
    ? adjustments.filter((entry) => entry.invoiceNumber === null).map(adjustmentLine)
    : [...agreedLines(booking, lines), ...adjustments.filter((entry) => countsFor(booking, entry)).map(adjustmentLine)];
  const ordered = [...invoiceLines.filter((line) => line.amountCents >= 0), ...invoiceLines.filter((line) => line.amountCents < 0)];
  return {
    templateVersion: TEMPLATE_VERSION,
    kind,
    related,
    currencySymbol,
    business: { name: business.name, address: business.address, phone: business.phone, terms: business.terms, logoHash: business.logoHash },
    customer: { ref: booking.customerRef, name: booking.customerName, phone: booking.customerPhone, address: booking.customerAddress },
    booking: {
      ref: booking.ref, eventName: booking.eventName, eventDate: booking.eventDate, venue: booking.venue,
      rentalStart: lines.rentals.length > 0 ? booking.rentalStart : null,
      rentalEnd: lines.rentals.length > 0 ? booking.rentalEnd : null,
      isCancelled: booking.status === 'cancelled',
    },
    lines: ordered,
    totalCents: sumCents(ordered.map((line) => line.amountCents)),
    // As they stood at issue. Later payments are shown on a separate statement.
    payments: payments
      .filter((entry) => entry.reversesId === null && entry.reversedById === null)
      .map(({ ref, type, entryDate, method, amountCents }) => ({ ref, type, entryDate, method, amountCents })),
    receivedCents: booking.receivedCents,
    balanceCents: booking.outstandingCents,
    bookingChargesCents: booking.billableCents,
  };
}

/**
 * PC-29 (the client, 2026-12-11): a quotation for a draft or confirmed booking, printed or saved as
 * a PDF. Only the agreed price: no number, no payments and no later charges. It is never stored.
 */
function quotationSnapshot({ booking, lines, business, currencySymbol }) {
  const ordered = [...lines.filter((line) => line.amountCents >= 0), ...lines.filter((line) => line.amountCents < 0)];
  return {
    templateVersion: TEMPLATE_VERSION,
    kind: 'quotation',
    related: null,
    currencySymbol,
    business: { name: business.name, address: business.address, phone: business.phone, terms: business.terms, logoHash: business.logoHash },
    customer: { ref: booking.customerRef, name: booking.customerName, phone: booking.customerPhone, address: booking.customerAddress },
    booking: {
      ref: booking.ref, eventName: booking.eventName, eventDate: booking.eventDate, venue: booking.venue,
      rentalStart: lines.some((line) => line.section === 'rental') ? booking.rentalStart : null,
      rentalEnd: lines.some((line) => line.section === 'rental') ? booking.rentalEnd : null,
      isCancelled: false,
      isConfirmed: booking.status === 'confirmed',
    },
    lines: ordered,
    totalCents: sumCents(ordered.map((line) => line.amountCents)),
    payments: [],
    receivedCents: 0,
    balanceCents: booking.contractTotalCents,
    // The stored agreed price: the lines must add up to it before a customer sees them.
    bookingChargesCents: booking.contractTotalCents,
  };
}

/** Credits against the agreed price fall away with it when a booking is cancelled. */
const countsFor = (booking, entry) => booking.status !== 'cancelled' || entry.type !== 'price_credit';

function agreedLines(booking, { menus, rentals, extras, sets = [] }) {
  if (booking.status === 'cancelled') return [];
  const single = (section, description, amountCents) => ({
    section, description, descriptionSi: '', quantity: 1, unitCents: amountCents, amountCents, adjustmentId: null,
  });
  return [
    ...menus.map((menu) => ({
      section: 'catering', description: menu.name, descriptionSi: '', quantity: menu.servings,
      unitCents: menu.agreedPriceCents, amountCents: menu.lineCents, adjustmentId: null,
      details: menu.items.map(({ nameEn, nameSi, portions }) => ({ nameEn, nameSi, portions })),
    })),
    // ADR 0011, PC-32: a set is one priced line with the set name only (the client, 2026-12-11).
    ...sets.map((set) => ({
      section: 'rental', description: set.nameEn || set.nameSi, descriptionSi: set.nameEn ? set.nameSi : '',
      quantity: set.quantity, unitCents: set.unitPriceCents, amountCents: set.lineCents, adjustmentId: null,
    })),
    // An item is billed only for the units booked singly; its units in sets are on the set line.
    ...rentals.filter((line) => line.quantity - (line.setQty ?? 0) > 0).map((line) => ({
      section: 'rental', description: line.nameEn || line.nameSi, descriptionSi: line.nameEn ? line.nameSi : '',
      quantity: line.quantity - (line.setQty ?? 0), unitCents: line.unitPriceCents, amountCents: line.lineCents, adjustmentId: null,
    })),
    ...(booking.transportChargeCents > 0 ? [single('transport', 'Transport', booking.transportChargeCents)] : []),
    ...extras.map((extra) => single('extra', extra.description, extra.amountCents)),
    ...(booking.discountCents > 0 ? [single('discount', discountLabel(booking), -booking.discountCents)] : []),
  ];
}

function adjustmentLine(entry) {
  const section = CHARGE_SECTIONS[entry.type];
  const sign = section ? 1 : -1;
  return {
    section: section ?? 'credit', description: entry.description, descriptionSi: entry.nameSi, quantity: entry.quantity,
    unitCents: sign * entry.unitCents, amountCents: sign * entry.amountCents, adjustmentId: entry.id,
  };
}
