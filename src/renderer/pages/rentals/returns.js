/**
 * The lines of a collection. Good, damaged and missing are three different facts about each unit (I-08, I-09, I-10).
 * Missing exists only after the last collection (Q13, PC-21): until then the rest is simply still out.
 */
import { button } from '../../components/buttons.js';
import { checkField, dateField, quantityField } from '../../components/fields.js';
import { namePair, namePairText } from '../../components/name-pair.js';
import { statusPill } from '../../components/status.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { count, formatDate, money, pluralize } from '../../lib/format.js';
import { headerCell, plainInput } from './dispatch.js';

export function makeReturnKind({ data, ctx }) {
  const lines = data.lines;
  const open = lines.filter((line) => line.outQty > 0);
  const qty = (name, label) => quantityField({ name, label, value: 0, min: 0, required: 'Enter a number. Use 0 for none.' });
  const good = Object.fromEntries(open.map((line) => [line.id, qty(`good${line.id}`, `Good: ${namePairText(line)}`)]));
  const damaged = Object.fromEntries(open.map((line) => [line.id, qty(`damaged${line.id}`, `Damaged: ${namePairText(line)}`)]));
  const isFinal = checkField({ name: 'isFinalCollection', label: 'This is the last collection: anything not handed back is missing', hint: 'Leave it off when more will come back on another trip.' });
  const deadline = dateField({ name: 'deadlineOn', label: 'Return or pay by', value: data.deadlineOn, hint: 'The customer must return or pay by this date. The program lists it but does not charge by itself.' });
  const deadlineBox = h('div', { class: 'sheet-deadline', hidden: true }, deadline.el);
  let sent = [];

  const cells = new Map(open.map((line) => [line.id, { missing: h('td', { class: 'num' }), charge: h('td') }]));
  /** What each line will show. Only the main process decides what is really missing or charged. */
  function paint() {
    deadlineBox.hidden = !isFinal.get();
    for (const line of open) {
      const typed = (good[line.id].get() ?? 0) + (damaged[line.id].get() ?? 0);
      const price = line.replacementPriceCents ?? line.currentReplacementPriceCents;
      const left = line.outQty - typed;
      const { missing, charge } = cells.get(line.id);
      missing.replaceChildren(isFinal.get() ? (left > 0 ? statusPill(count(left), 'warning') : count(Math.max(left, 0))) : h('span', { class: 'is-muted' }, '-'));
      const damagedUnits = damaged[line.id].get() ?? 0;
      charge.replaceChildren(price === null && (damagedUnits > 0 || (isFinal.get() && left > 0))
        ? statusPill('Replacement price not set', 'warning')
        : h('span', { class: 'cell-stack' },
          damagedUnits > 0 ? h('span', null, `${count(damagedUnits)} x ${money(price)} proposed`) : h('span', { class: 'is-muted' }, '-'),
          isFinal.get() && left > 0 ? h('small', null, 'Missing: the charge waits') : null));
    }
    total.textContent = `This trip: ${pluralize(open.reduce((sum, line) => sum + (good[line.id].get() ?? 0) + (damaged[line.id].get() ?? 0), 0), 'unit')} back`;
  }
  const total = h('td', { class: 'num', colspan: 2 });
  isFinal.onChange(paint);
  for (const field of [...Object.values(good), ...Object.values(damaged)]) field.onChange(paint);

  const rows = lines.map((line) => {
    const isOpen = good[line.id] !== undefined;
    const back = line.returnedGoodQty + line.returnedDamagedQty;
    return h('tr', null,
      h('td', null, h('span', { class: 'cell-stack' }, namePair(line), h('small', null, line.itemCode))),
      h('td', { class: 'num' }, count(line.dispatchedQty)), h('td', { class: 'num' }, count(back)),
      h('td', { class: 'num' }, isOpen ? h('span', { class: 'cell-stack num' }, count(line.outQty), line.missingQty > 0 ? h('small', null, `${count(line.missingQty)} marked missing`) : null) : h('span', { class: 'is-muted' }, 'Done')),
      h('td', null, isOpen ? plainInput(good[line.id]) : ''), h('td', null, isOpen ? plainInput(damaged[line.id]) : ''),
      isOpen ? cells.get(line.id).missing : h('td'), isOpen ? cells.get(line.id).charge : h('td'));
  });

  const allGood = () => { for (const line of open) { good[line.id].reset(line.outQty); damaged[line.id].reset(0); } paint(); };
  const fields = { ...Object.fromEntries(open.flatMap((line) => [[`good${line.id}`, good[line.id]], [`damaged${line.id}`, damaged[line.id]]])) };

  paint();
  return {
    headerFields: { isFinalCollection: isFinal, deadlineOn: deadline },
    headerEls: [h('div', { class: 'sheet-final' }, isFinal.el, deadlineBox)],
    lineFields: fields,
    tools: open.length > 0 ? [button({ label: 'Everything came back in good condition', icon: 'package-check', onClick: allGood })] : [],
    table: h('div', { class: 'table-scroll panel' }, h('table', { class: 'table table--lines sheet-table sheet-table--return', 'aria-label': 'Equipment to collect' },
      h('thead', null, h('tr', null, headerCell('Item'), headerCell('Sent out', true), headerCell('Collected before', true), headerCell('Still out', true), headerCell('Good'), headerCell('Damaged'), headerCell('Missing', true), headerCell('Charge'))),
      h('tbody', null, rows), h('tfoot', null, h('tr', null, h('td', { colspan: 4 }), total, h('td', { colspan: 2 }))))),
    validate(values) {
      const names = Object.keys(fields);
      const problems = {};
      const anything = names.some((name) => values[name]);
      if (!anything && !values.isFinalCollection && names.length > 0) problems[names[0]] = 'Enter what came back for at least one item.';
      if (values.isFinalCollection && !values.deadlineOn) problems.deadlineOn = 'Date is missing. Choose the day the customer must return or pay by.';
      return problems;
    },
    order: () => sent,
    send(common, values) {
      const chosen = open.filter((line) => (values[`good${line.id}`] ?? 0) + (values[`damaged${line.id}`] ?? 0) > 0);
      sent = chosen.map((line) => ({ goodQty: `good${line.id}`, damagedQty: `damaged${line.id}` }));
      return api.rentals.recordReturn({
        ...common, isFinalCollection: values.isFinalCollection, deadlineOn: values.isFinalCollection ? values.deadlineOn : null,
        lines: chosen.map((line) => ({ lineId: line.id, goodQty: values[`good${line.id}`] ?? 0, damagedQty: values[`damaged${line.id}`] ?? 0 })),
      });
    },
    done(result) {
      const back = result.goodQty + result.damagedQty;
      const go = (view) => () => ctx.navigate(`/rentals/losses?view=${view}&search=${encodeURIComponent(data.booking.ref)}`);
      return {
        toast: `Collection saved: ${count(back)} collected, ${count(result.outQty)} still out.`,
        banners: [
          { tone: 'success', title: `${result.ref} saved.`, text: `${pluralize(back, 'unit')} collected. ${count(result.outQty)} still out.` },
          ...(result.missingQty > 0 ? [{ tone: 'warning', title: `${pluralize(result.missingQty, 'unit')} missing.`, text: `Return or pay by ${formatDate(result.deadlineOn)}. Nothing is charged by itself.`, action: { label: 'Open Missing & damaged', onClick: go('missing') } }] : []),
          ...(result.damagedQty > 0 ? [{ tone: 'info', title: `${pluralize(result.damagedQty, 'unit')} damaged.`, text: 'A charge at the replacement price is proposed. Confirm or waive it in Missing & damaged.', action: { label: 'Open Missing & damaged', onClick: go('open') } }] : []),
        ],
      };
    },
  };
}
