import { formatDateWithDay, formatTime } from '../../shared/dates.js';
import { css, html, names, words } from './html.js';
import { INTERNAL_NOTE, INTERNAL_STYLES } from './internal.js';
import { page } from './page.js';

const count = (value) => value.toLocaleString('en-US');
const moment = (date, time) => [formatDateWithDay(date), formatTime(time)].filter(Boolean).join(', ');

/** For the person who loads and delivers (Q11). It has no prices, and only the notes about the trip. */
export function dispatchNoteView({ trip, tripNumber, booking, lines }) {
  const filled = (facts) => facts.filter(([, value]) => value);
  return {
    ref: trip.ref,
    tripNumber: `Trip ${tripNumber} for ${booking.ref}`,
    customer: { name: booking.customerName, phones: [booking.customerPhone, booking.customerPhoneAlt].filter(Boolean).join(', ') },
    place: booking.venue || booking.customerAddress,
    trip: filled([['Leaves', moment(trip.tripDate, trip.tripTime)], ['Person', trip.responsiblePerson], ['Vehicle', trip.vehicle]]),
    event: filled([['Event', booking.eventName], ['Event date', moment(booking.eventDate, booking.requiredTime)]]),
    lines: lines.map((line) => ({
      code: line.itemCode, name: { en: line.nameEn, si: line.nameSi },
      sent: count(line.sentQty), booked: count(line.bookedQty), left: count(line.leftQty),
    })),
    total: count(lines.reduce((total, line) => total + line.sentQty, 0)),
    notes: filled([['Trip', trip.notes], ['Transport', booking.transportNote]]),
  };
}

const STYLES = css`
.reference { font-size: 12pt; font-weight: 600; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; margin: 5mm 0 6mm; }
.who { font-size: 12pt; font-weight: 600; }
.parties dl { display: grid; grid-template-columns: auto 1fr; gap: 0.5mm 4mm; }
.parties dt { color: var(--soft); }
.grid { font-size: 10.5pt; }
.grid td { padding-top: 2mm; padding-bottom: 2mm; }
.grid .name { width: 100%; }
.grid .code { white-space: nowrap; }
.grid th.number { min-width: 19mm; }
.grid .sent { font-size: 12pt; font-weight: 600; }
/* Wide enough to write a count by hand. */
.check { min-width: 22mm; }
.grid td.check { border: 0.75pt solid var(--strong); border-top: 0; }
.grid th.check { padding-left: 2mm; }
.gap { min-width: 4mm; }
.grid .sum td { border-bottom: 0; }
.sum { break-before: avoid; }
.notes { break-inside: avoid; margin-top: 7mm; }
.notes p { margin-top: 1mm; }`;

const facts = (entries) => html`<dl>${entries.map(([label, value]) => html`<dt>${label}</dt><dd>${words(value)}</dd>`)}</dl>`;

export function dispatchNoteHtml(view) {
  const body = html`
<header class="top"><div><h1>Dispatch note</h1><p>${view.tripNumber}</p></div><p class="reference">${view.ref}</p></header>
<section class="parties">
<div><h2>Deliver to</h2><p class="who">${words(view.customer.name)}</p><p>${view.customer.phones}</p>
${view.place && html`<p class="lines">${words(view.place)}</p>`}</div>
<div><h2>Trip</h2>${facts([...view.trip, ...view.event])}</div>
</section>
<table class="grid">
<thead><tr><th>Code</th><th class="name">Item</th><th class="number">On this trip</th><th class="number">Booked</th><th class="number">Still to send</th><th class="gap"></th><th class="check">Counted</th></tr></thead>
<tbody>${view.lines.map((line) => html`
<tr><td class="code">${line.code}</td><td>${names(line.name)}</td><td class="number sent">${line.sent}</td><td class="number">${line.booked}</td>
<td class="number">${line.left}</td><td class="gap"></td><td class="check"></td></tr>`)}
${view.lines.length === 0 && html`<tr><td colspan="7">The entry was corrected. Nothing left the store on this trip.</td></tr>`}
<tr class="sum"><td></td><td class="strong">All units on this trip</td><td class="number sent">${view.total}</td><td colspan="4"></td></tr></tbody>
</table>
${view.notes.length > 0 && html`<section class="notes"><h2>Notes</h2>${view.notes.map(([label, text]) => html`<p class="lines"><span class="soft">${label}:</span> ${words(text)}</p>`)}</section>`}`;
  return page({ title: view.ref, reference: view.ref, note: INTERNAL_NOTE, styles: html`${INTERNAL_STYLES}${STYLES}`, body });
}
