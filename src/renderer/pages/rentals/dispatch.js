/**
 * The lines of a send-out trip. Several trips per booking are normal: staff send what is in the store now and the rest later.
 * The main process refuses more than is still to send or in the store, and no override changes that (I-07, RL-01).
 */
import { button } from '../../components/buttons.js';
import { quantityField, textField } from '../../components/fields.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, pluralize } from '../../lib/format.js';
import { openNoteDialog } from '../invoices/document.js';

export const headerCell = (label, numeric = false) => h('th', { scope: 'col', class: numeric ? 'num' : '' }, label);
/** The label stays for screen readers, because the column heading is the visible one. */
export function plainInput(field) {
  field.el.querySelector('label')?.classList.add('sr-only');
  return field.el;
}

export function makeDispatchKind({ data }) {
  const lines = data.lines;
  const open = lines.filter((line) => line.remainingQty > 0);
  const fields = Object.fromEntries(open.map((line) => [`send${line.id}`, quantityField({
    name: `send${line.id}`, label: `Sending now: ${namePairText(line)}`, value: 0, min: 0, required: 'Enter a number. Use 0 for none.',
  })]));
  const vehicle = textField({ name: 'vehicle', label: 'Vehicle or transport', optional: true, maxLength: 120 });
  let sent = [];
  const total = h('td', { class: 'num', colspan: 2 }, '');
  const paintTotal = () => { total.textContent = `This trip: ${pluralize(Object.values(fields).reduce((sum, field) => sum + (field.get() ?? 0), 0), 'unit')}`; };
  Object.values(fields).forEach((field) => field.onChange(paintTotal));
  paintTotal();

  /** Fills what can go now. The main process still checks it (I-07). */
  const waitingPaints = [];
  const fill = (line) => {
    fields[`send${line.id}`].reset(Math.min(line.remainingQty, line.onHandQty));
    paintTotal();
    waitingPaints.forEach((paint) => paint());
  };

  /** L5: other bookings that should have had this item by today. A warning only: staff decide who gets what. */
  const waitingNote = (line, field) => {
    const waiting = line.waitingToday ?? [];
    if (!field || waiting.length === 0) return null;
    const needed = waiting.reduce((total, other) => total + other.quantity, 0);
    const note = h('small', { class: 'is-warn', role: 'status', hidden: true },
      `Leaves too few for ${waiting.map((other) => `${other.ref} (${count(other.quantity)})`).join(', ')}, due to go today`);
    const paint = () => { note.hidden = (field.get() ?? 0) <= line.onHandQty - needed; };
    field.onChange(paint);
    waitingPaints.push(paint);
    paint();
    return note;
  };

  const rows = lines.map((line) => {
    const field = fields[`send${line.id}`];
    const short = line.remainingQty > line.onHandQty;
    return h('tr', null,
      h('td', null, h('span', { class: 'cell-stack' }, namePair(line), h('small', null, line.itemCode))),
      h('td', { class: 'num' }, count(line.quantity)), h('td', { class: 'num' }, count(line.dispatchedQty)),
      h('td', { class: 'num' }, line.remainingQty > 0 ? count(line.remainingQty) : h('span', { class: 'is-muted' }, 'Done')),
      h('td', { class: 'num' }, line.remainingQty > 0 ? h('span', { class: 'cell-stack num' }, count(line.onHandQty), short ? h('small', { class: 'is-warn' }, 'Not enough') : null) : ''),
      h('td', null, field ? h('span', { class: 'cell-stack' }, plainInput(field), waitingNote(line, field)) : ''),
      h('td', null, field ? button({ label: 'All', variant: 'secondary', size: 'sm', title: 'Fill what can be sent now', 'aria-label': `Send all that can go: ${namePairText(line)}`, onClick: () => { fill(line); field.focus(); } }) : ''));
  });

  return {
    headerFields: { vehicle }, headerEls: [vehicle.el],
    lineFields: fields,
    tools: open.length > 1 ? [button({ label: 'Send everything that is left', icon: 'truck', onClick: () => open.forEach(fill) })] : [],
    table: h('div', { class: 'table-scroll panel' }, h('table', { class: 'table table--lines sheet-table', 'aria-label': 'Equipment to send out' },
      h('thead', null, h('tr', null, headerCell('Item'), headerCell('Booked', true), headerCell('Sent so far', true), headerCell('Still to send', true), headerCell('In store now', true), headerCell('Sending now'), h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'Quick fill')))),
      h('tbody', null, rows), h('tfoot', null, h('tr', null, h('td', { colspan: 5 }), total))),
    ),
    validate(values) {
      const names = Object.keys(fields);
      return names.every((name) => !values[name]) ? { [names[0]]: 'Enter a quantity for at least one item.' } : {};
    },
    order: () => sent,
    send(common, values) {
      const chosen = open.filter((line) => (values[`send${line.id}`] ?? 0) > 0);
      sent = chosen.map((line) => ({ quantity: `send${line.id}` }));
      return api.rentals.recordDispatch({ ...common, vehicle: values.vehicle, lines: chosen.map((line) => ({ lineId: line.id, quantity: values[`send${line.id}`] })) });
    },
    done: (result) => ({
      toast: `${result.ref} saved: ${pluralize(result.sentQty, 'unit')} sent out. ${count(result.remainingQty)} still to send.`,
      banners: [{
        tone: 'success', title: `${result.ref} saved.`,
        text: `${pluralize(result.sentQty, 'unit')} sent out. ${result.remainingQty > 0 ? `${count(result.remainingQty)} still to send on another trip.` : 'Everything has been sent out.'}`,
        action: { label: 'Print dispatch note', onClick: () => openNoteDialog(result.tripId, result.ref) },
      }],
    }),
  };
}
