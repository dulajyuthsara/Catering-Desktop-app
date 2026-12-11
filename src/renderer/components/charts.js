/**
 * Charts built from plain boxes, so text keeps its size at every window width. Figures come ready from the main
 * process: here they only get a length.
 *
 * Every chart returns { el, toggle }. `toggle` is a "Show as table" button for the head of its panel, because a
 * length can be compared but not read exactly. Colour never works alone: there are a legend, a fixed order and
 * a text for each bar, shown on hover and on keyboard focus.
 */
import { h } from '../lib/dom.js';
import { button } from './buttons.js';
import { attachTooltip } from './tooltip.js';

const ROUND = [1, 2, 2.5, 5, 10];

/** Round values from zero to just above the largest one: 0, 250, 500, 750. `whole` is for things that are counted. */
export function axisTicks(largest, { whole = false } = {}) {
  if (!(largest > 0)) return [0, 1];
  const rough = largest / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = ROUND.find((factor) => factor * power >= rough) * power;
  if (whole) step = Math.max(1, Math.ceil(step));
  const ticks = [0];
  while (ticks.at(-1) < largest) ticks.push(ticks.length * step);
  return ticks;
}

const swatch = (color) => h('i', { class: 'chart__swatch', style: { background: `var(${color})` }, 'aria-hidden': 'true' });

function withTable({ label, picture, head, rows, caption }) {
  const table = h('table', { class: 'table table--lines chart__table', 'aria-label': label, hidden: true },
    h('thead', null, h('tr', null, head.map((text, index) => h('th', { scope: 'col', class: index > 0 ? 'num' : '' }, text)))),
    h('tbody', null, rows.map((row) => h('tr', null, row.map((text, index) => h(index === 0 ? 'th' : 'td', { scope: index === 0 ? 'row' : undefined, class: index > 0 ? 'num' : '' }, text))))));
  const toggle = button({
    label: 'Show as table', variant: 'quiet', size: 'sm',
    onClick: () => {
      table.hidden = !table.hidden;
      picture.hidden = !table.hidden;
      toggle.querySelector('.btn__label').textContent = table.hidden ? 'Show as table' : 'Show as chart';
    },
  });
  return { el: h('div', { class: 'chart', role: 'group', 'aria-label': label }, picture, table, caption ? h('p', { class: 'chart__caption' }, caption) : null), toggle };
}

/** One tab stop for the whole chart. The arrow keys move between its parts. */
function rove(parts) {
  parts.forEach((part, index) => {
    part.tabIndex = index === parts.length - 1 ? 0 : -1;
    part.addEventListener('keydown', (event) => {
      const next = { ArrowLeft: index - 1, ArrowUp: index - 1, ArrowRight: index + 1, ArrowDown: index + 1, Home: 0, End: parts.length - 1 }[event.key];
      if (next === undefined || !parts[next]) return;
      event.preventDefault();
      for (const other of parts) other.tabIndex = -1;
      parts[next].tabIndex = 0;
      parts[next].focus();
    });
  });
  return parts;
}

function described(element, lines) {
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', lines.join(', '));
  attachTooltip(element, () => lines.join('\n'), { delay: 0 });
  return element;
}

/**
 * Columns over time, up to three beside each other.
 * series: [{ label, color: '--chart-income' }], rows: [{ label: 'Dec 2026', short: 'Dec', values: [1, 2] }].
 * A value below zero (a month in which more was reversed than received) has no column. Its text and the table show it.
 */
export function columnChart({ label, series, rows, format, axisFormat = format, whole = false, caption }) {
  const ticks = axisTicks(Math.max(...rows.flatMap((row) => row.values)), { whole });
  const top = ticks.at(-1);
  const share = (value) => `${(Math.max(value, 0) / top) * 100}%`;
  const bands = rove(rows.map((row) => described(h('div', { class: 'chart__band' },
    h('div', { class: 'chart__columns' }, row.values.map((value, index) => h('i', { class: 'chart__column', style: { height: share(value), background: `var(${series[index].color})` } }))),
    h('span', { class: 'chart__x' }, row.short)),
  [row.label, ...row.values.map((value, index) => `${series[index].label}: ${format(value)}`)])));
  const picture = h('div', null,
    series.length > 1 ? h('ul', { class: 'chart__legend' }, series.map((entry) => h('li', null, swatch(entry.color), entry.label))) : null,
    h('div', { class: 'chart__plot' },
      h('div', { class: 'chart__axis', 'aria-hidden': 'true' }, ticks.map((tick) => h('span', { style: { bottom: share(tick) } }, axisFormat(tick)))),
      h('div', { class: 'chart__area' },
        h('div', { class: 'chart__grid', 'aria-hidden': 'true' }, ticks.map((tick) => h('i', { style: { bottom: share(tick) } }))), bands)));
  return withTable({ label, picture, head: ['Month', ...series.map((entry) => entry.label)], rows: rows.map((row) => [row.label, ...row.values.map(format)]), caption });
}

/** Horizontal bars in the order given, with the exact value at the right. */
export function barChart({ label, rows, color, format, head }) {
  const largest = Math.max(...rows.map((row) => row.value));
  const bars = rove(rows.map((row) => described(h('div', { class: 'chart__row' },
    h('span', { class: 'truncate' }, row.label),
    h('span', { class: 'chart__track' }, h('i', { style: { width: `${(row.value / largest) * 100}%`, background: `var(${color})` } })),
    h('span', { class: 'num' }, format(row.value))), [row.label, format(row.value)])));
  return withTable({ label, picture: h('div', { class: 'chart__rows' }, bars), head, rows: rows.map((row) => [row.label, format(row.value)]) });
}

/** One whole in parts: 104 paid, 28 part paid. parts: [{ label, value, color }]. Empty parts are left out of the bar. */
export function segmentedBar({ label, parts, format, head }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const shown = parts.filter((part) => part.value > 0);
  const segments = rove(shown.map((part) => described(h('div', { class: 'chart__segment', style: { flexGrow: String(part.value), background: `var(${part.color})` } },
    part.value / total >= 0.08 ? format(part.value) : ''), [part.label, format(part.value), `${Math.round((part.value / total) * 100)}%`])));
  const picture = h('div', null, h('div', { class: 'chart__segments' }, segments),
    h('ul', { class: 'chart__legend' }, parts.map((part) => h('li', null, swatch(part.color), `${part.label} `, h('strong', null, format(part.value))))));
  return withTable({ label, picture, head, rows: parts.map((part) => [part.label, format(part.value)]) });
}
