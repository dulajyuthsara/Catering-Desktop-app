import { PAYMENT_METHODS } from '../../shared/constants.js';
import { formatDate, formatDateRange, formatDateWithDay, toBusinessDate } from '../../shared/dates.js';
import { formatAmount, formatMoney, sumCents } from '../../shared/money.js';
import { css, html, names, words } from './html.js';
import { logoAddress, page } from './page.js';

/**
 * Layout 1 of the customer invoice (Q8, Q14 to Q17, SR 4.6). Neutral until the client's own bill
 * arrives (PC-12). Once real invoices exist, this file must not change what it prints (F-04):
 * add a version 2 beside it. tests/unit/documents-invoice.test.js notices any change.
 */

/** Neighbouring lines of one kind share a heading. */
const GROUPS = {
  catering: 'Food', rental: 'Equipment', transport: 'Other charges', extra: 'Other charges',
  replacement: 'Lost or damaged equipment', cancellation: 'Cancellation', discount: 'Reductions', credit: 'Reductions',
};
const COUNTED = ['catering', 'rental', 'replacement'];

const signed = ({ type, amountCents }) => (type === 'refund' ? -amountCents : amountCents);

/**
 * The stored figures must agree with each other before a customer sees them. Nothing here is a
 * second way to work out a balance: it only compares what was stored at issue (F-08).
 */
export function addsUp({ kind, lines, totalCents, payments, receivedCents, balanceCents, bookingChargesCents }) {
  return lines.every((line) => line.unitCents * line.quantity === line.amountCents)
    && sumCents(lines.map((line) => line.amountCents)) === totalCents
    && sumCents(payments.map(signed)) === receivedCents
    && bookingChargesCents - receivedCents === balanceCents
    && (kind === 'supplementary' || totalCents === bookingChargesCents);
}

/**
 * Everything on the paper, as text. F-13: it reads only the snapshot, which has no costs and no
 * internal notes. The reason for a void is an internal note too, so it is not printed.
 *
 * @param {object} invoice `snapshot`, and for an issued invoice what happened to it later
 * @param {{date: string, payments: object[], receivedCents: number, balanceCents: number, bookingChargesCents: number}|null} since
 *   the booking today, only when money moved after issue
 */
export function invoiceView({ snapshot, isVoid = false, voidedAt = null, replacedByNumber = null }, since = null) {
  const { business, customer, booking, related, number = null, issueDate = null } = snapshot;
  const isSupplementary = snapshot.kind === 'supplementary';
  const money = (cents) => formatMoney(cents, snapshot.currencySymbol).replace(' ', '\u00A0');

  const paymentRow = (entry) => ({
    label: `${formatDate(entry.entryDate)}, ${entry.type === 'refund' ? 'refund, ' : ''}${PAYMENT_METHODS[entry.method].toLowerCase()} (${entry.ref})`,
    amount: formatAmount(signed(entry)),
  });
  /** A minus sign before an amount owed is easily misread, so credit is said in words. */
  const balanceRow = (cents, receivedCents, suffix = '') => {
    if (cents < 0) return { label: `In credit${suffix}`, amount: money(-cents), isMain: true };
    return { label: `Balance due${suffix}${cents === 0 && receivedCents > 0 ? ' (paid in full)' : ''}`, amount: money(cents), isMain: true };
  };

  const groups = [];
  for (const line of snapshot.lines) {
    const title = GROUPS[line.section];
    if (groups.at(-1)?.title !== title) groups.push({ title, lines: [] });
    const isCounted = COUNTED.includes(line.section) || line.quantity !== 1;
    groups.at(-1).lines.push({
      name: { en: line.description, si: line.descriptionSi },
      dishes: (line.details ?? []).map(({ nameEn, nameSi, portions }) => ({ en: nameEn, si: nameSi, portions })),
      quantity: isCounted ? line.quantity.toLocaleString('en-US') : '',
      unit: isCounted ? formatAmount(line.unitCents) : '',
      amount: formatAmount(line.amountCents),
    });
  }

  return {
    title: number === null ? 'Preview' : (isSupplementary && 'Supplementary invoice') || 'Invoice',
    number,
    date: formatDate(issueDate),
    isVoid,
    notices: [
      isVoid && `VOID since ${formatDate(toBusinessDate(new Date(voidedAt)))}.${replacedByNumber ? ` ${replacedByNumber} replaces it.` : ''}`,
      number === null && 'This is not an invoice yet. It gets its number and date when it is issued.',
      related && (isSupplementary
        ? `This adds to ${related.number} of ${formatDate(related.issueDate)}. Only the charges that came later are listed here.`
        : `This replaces ${related.number} of ${formatDate(related.issueDate)}, and any supplementary invoice that added to it.`),
      booking.isCancelled && 'The booking was cancelled. Only the charges that remain are listed.',
    ].filter(Boolean),
    business: { name: business.name, address: business.address, phone: business.phone, logo: logoAddress(business.logoHash) },
    customer: { name: customer.name, phone: customer.phone, address: customer.address },
    event: {
      name: booking.eventName,
      facts: [
        ['Event date', formatDateWithDay(booking.eventDate)], ['Place', booking.venue],
        ['Rental period', formatDateRange(booking.rentalStart, booking.rentalEnd)], ['Booking', booking.ref],
      ].filter(([, value]) => value),
    },
    currency: snapshot.currencySymbol,
    groups,
    totals: [
      { label: isSupplementary ? 'Total of this invoice' : 'Total', amount: money(snapshot.totalCents), isMain: true },
      // The customer holds two bills and has one balance, so this one shows how they fit together (PC-24).
      ...(isSupplementary ? [
        { label: 'Earlier charges for this booking', amount: formatAmount(snapshot.bookingChargesCents - snapshot.totalCents) },
        { label: 'Booking total', amount: money(snapshot.bookingChargesCents), isMain: true },
      ] : []),
      ...snapshot.payments.map(paymentRow),
      // Not "by <issue date>": a payment taken later on the same day is not in the snapshot, and the customer
      // would read its absence as lost money. Reprints show later payments in `since`.
      { label: issueDate ? 'Payments received before this invoice' : 'Payments received', amount: money(snapshot.receivedCents) },
      balanceRow(snapshot.balanceCents, snapshot.receivedCents, isSupplementary ? ' for the booking' : ''),
    ],
    since: since && {
      title: `Payments received as at ${formatDate(since.date)}`,
      rows: [
        {
          label: since.bookingChargesCents === snapshot.bookingChargesCents ? 'Booking total' : 'Booking total, with changes after this invoice',
          amount: money(since.bookingChargesCents),
        },
        ...since.payments.map(paymentRow),
        { label: 'Payments received', amount: money(since.receivedCents) },
        balanceRow(since.balanceCents, since.receivedCents, ' on this day'),
      ],
    },
    terms: business.terms,
  };
}

/**
 * PC-29: a quotation in the same layout. It is not an invoice, so it has no number, no payments and
 * no balance, and says so. Its date is the day it was made.
 */
export function quotationView(snapshot, date) {
  const view = invoiceView({ snapshot });
  const total = view.totals[0];
  return {
    ...view,
    title: 'Quotation',
    number: snapshot.booking.ref,
    date: formatDate(date),
    notices: [snapshot.booking.isConfirmed
      ? 'This is a quotation, not an invoice. The booking is confirmed and these prices are agreed.'
      : 'This is a quotation, not an invoice. The equipment is reserved only when the booking is confirmed.'],
    totals: [{ ...total, label: 'Total' }],
    since: null,
  };
}

const STYLES = css`
.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10mm; padding-bottom: 5mm; border-bottom: 1.5pt solid #D4A853; }
.business { flex: 1; min-width: 0; }
.logo { display: block; max-width: 70mm; max-height: 22mm; margin-bottom: 3mm; object-fit: contain; object-position: left center; }
.business-name { font: 600 17pt/1.25 var(--display); color: var(--brand); }
.business p { margin-top: 1mm; font-size: 9pt; color: var(--soft); }
.title { flex: none; max-width: 75mm; text-align: right; }
h1 { font: 600 17pt/1.25 var(--display); }
.title .reference { margin-top: 1mm; font-size: 12pt; font-weight: 600; font-variant-numeric: tabular-nums; }
.notice { margin-top: 4mm; padding: 2mm 3mm; border: 0.75pt solid var(--strong); font-size: 9.5pt; }
.strong { font-weight: 600; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; margin: 6mm 0 7mm; }
h2 { margin-bottom: 1mm; font-size: 9pt; font-weight: 600; color: var(--soft); }
.who { font-size: 11pt; font-weight: 600; }
.parties p:not(.who) { margin-top: 0.5mm; }
dl { display: grid; grid-template-columns: auto 1fr; gap: 0.5mm 4mm; margin-top: 0.5mm; }
dt { color: var(--soft); }
.charges { font-size: 10.5pt; }
.charges th { padding: 0 0 1.5mm 4mm; border-bottom: 1pt solid var(--ink); font-size: 9pt; font-weight: 600; vertical-align: bottom; }
.charges td { padding: 1.6mm 0 1.6mm 4mm; border-bottom: 0.5pt solid var(--line); }
.charges th:first-child, .charges td:first-child { padding-left: 0; }
.charges th:first-child { width: 100%; }
.charges .group td { padding-top: 3.5mm; padding-bottom: 0.5mm; border-bottom: 0; font-size: 9pt; font-weight: 600; color: var(--soft); }
.group, .group td { break-after: avoid; }
.dishes { list-style: none; margin-top: 0.5mm; padding-left: 3mm; font-size: 9pt; color: var(--soft); }
/* The totals stay in one piece, and the last line stays with them. They never begin a page alone. */
.totals { break-inside: avoid; break-before: avoid; }
.totals td, .since td { padding: 1mm 0 1mm 4mm; border: 0; }
.totals td:first-child, .since td:first-child { text-align: right; }
.totals tr:first-child td { padding-top: 3mm; }
.main td { font-weight: 600; }
.totals .main:last-child td { border-top: 1pt solid var(--ink); border-bottom: 2.5pt double var(--ink); padding: 2mm 0 2mm 4mm; font-size: 12pt; }
.since { break-inside: avoid; margin-top: 7mm; padding: 3mm 4mm; border: 0.75pt solid var(--strong); }
.since h2 { margin: 0; font-size: 10.5pt; color: var(--ink); }
.since td:first-child { width: 100%; }
.since .main td { border-top: 0.75pt solid var(--ink); }
.terms { margin-top: 8mm; font-size: 9pt; }
.terms h2 { break-after: avoid; }
.terms p { orphans: 3; widows: 3; }
/* An outline, so it is visible in black and white and the text under it can still be read. A fixed box is printed on every page. */
.void { position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none; font: 600 150pt/1 var(--ui); letter-spacing: 8pt;
  color: transparent; -webkit-text-stroke: 2.5pt rgba(0, 0, 0, 0.32); }
.void span { rotate: -35deg; }
@media screen { .void { position: absolute; } }`;

const totalRows = (rows, span) => rows.map(({ label, amount, isMain }) => html`
<tr class="${isMain ? 'main' : 'plain'}"><td colspan="${span}">${label}</td><td class="number">${amount}</td></tr>`);

const dish = (entry) => html`<li>${words(entry.en || entry.si)}${entry.en && entry.si && html` · ${words(entry.si)}`}${entry.portions > 1 && ` × ${entry.portions}`}</li>`;

const chargeLine = (line) => html`
<tr><td>${names(line.name)}${line.dishes.length > 0 && html`<ul class="dishes">${line.dishes.map(dish)}</ul>`}</td>
<td class="number">${line.quantity}</td><td class="number">${line.unit}</td><td class="number">${line.amount}</td></tr>`;

export function invoiceHtml(view) {
  const { business, customer, event, since } = view;
  const body = html`
${view.isVoid && html`<div class="void" aria-hidden="true"><span>VOID</span></div>`}
<header class="top">
<div class="business">${business.logo && html`<img class="logo" src="${business.logo}" alt="">`}
<div class="business-name">${words(business.name)}</div>
${business.address && html`<p class="lines">${words(business.address)}</p>`}${business.phone && html`<p>${business.phone}</p>`}</div>
<div class="title"><h1>${view.title}</h1>${view.number && html`<p class="reference">${view.number}</p><p>${view.date}</p>`}</div>
</header>
${view.notices.map((text, index) => html`<p class="${view.isVoid && index === 0 ? 'notice strong' : 'notice'}">${text}</p>`)}
<section class="parties">
<div><h2>Customer</h2><p class="who">${words(customer.name)}</p>${customer.phone && html`<p>${customer.phone}</p>`}
${customer.address && html`<p class="lines">${words(customer.address)}</p>`}</div>
<div><h2>Event</h2><p class="who">${words(event.name)}</p>
<dl>${event.facts.map(([label, value]) => html`<dt>${label}</dt><dd>${words(value)}</dd>`)}</dl></div>
</section>
<table class="charges">
<thead><tr><th>Description</th><th class="number">Quantity</th><th class="number">Price (${view.currency})</th><th class="number">Amount (${view.currency})</th></tr></thead>
${view.groups.map((group) => html`<tbody><tr class="group"><td colspan="4">${group.title}</td></tr>${group.lines.map(chargeLine)}</tbody>`)}
<tbody class="totals">${totalRows(view.totals, 3)}</tbody>
</table>
${since && html`<section class="since"><h2>${since.title}</h2><table>${totalRows(since.rows, 1)}</table></section>`}
${view.terms && html`<section class="terms"><h2>Terms and conditions</h2><p class="lines">${words(view.terms)}</p></section>`}`;
  const reference = view.number ?? view.title;
  return page({ title: reference, reference: view.isVoid ? `${reference} - VOID` : reference, styles: STYLES, body });
}
