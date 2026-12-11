/**
 * Calendar (SCREENS section 8): events, send outs and collections of one month. The main process decides what belongs
 * on a day and what is overdue. A day opens as a list with phone numbers, because the next step is usually a call.
 */
import { addDays, addMonths, daysBetween, formatMonth, monthEnd, monthOf, monthStart, weekdayOf } from '/shared/dates.js';
import { button, iconButton } from '../../components/buttons.js';
import { openDrawer } from '../../components/dialog.js';
import { checkField } from '../../components/fields.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { statusLabel, statusPill } from '../../components/status.js';
import { attachTooltip } from '../../components/tooltip.js';
import { api, detailsOf } from '../../lib/api.js';
import { h, icon } from '../../lib/dom.js';
import { formatDateWithDay, formatTime, pluralize } from '../../lib/format.js';
import { session } from '../../lib/session.js';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CHIP_HEIGHT = 22; // 20px and the gap
const DAY_NUMBER_HEIGHT = 26;

const KINDS = {
  event: { icon: 'calendar-days', title: 'Events', text: (entry) => `${entry.time ? `${formatTime(entry.time)} ` : ''}${entry.eventName}`, units: () => '' },
  dispatch: { icon: 'truck', title: 'Send out', text: (entry) => `${entry.done ? 'Sent out' : 'Send out'} ${entry.ref}`, units: (entry) => (entry.done ? 'all sent' : `${pluralize(entry.units, 'unit')} to send`) },
  collect: { icon: 'package-check', title: 'Collect back', text: (entry) => (entry.isOverdue ? `Overdue ${entry.ref}` : `${entry.done ? 'Collected' : 'Collect'} ${entry.ref}`), units: (entry) => (entry.done ? 'all collected' : `${pluralize(entry.units, 'unit')} out`) },
};
/** "Send out", "Sent out", "Collect", "Collected", "Overdue": the first word of a chip. */
const verbOf = (entry) => KINDS[entry.kind].text(entry).replace(` ${entry.ref}`, '');
const isDraft = (entry) => entry.status === 'draft';
const lookOf = (entry) => (isDraft(entry) ? 'draft' : entry.isOverdue ? 'overdue' : entry.done ? 'done' : entry.kind);

/** Whole weeks, Sunday first, that cover the month. */
function weeksOf(month) {
  const first = addDays(monthStart(month), -weekdayOf(monthStart(month)));
  const count = Math.ceil((daysBetween(first, monthEnd(month)) + 1) / 7);
  return Array.from({ length: count }, (_, week) => Array.from({ length: 7 }, (__, day) => addDays(first, week * 7 + day)));
}

function chip(entry) {
  const { icon: iconName, text } = KINDS[entry.kind];
  const words = `${isDraft(entry) ? 'Draft: ' : ''}${text(entry)}`; // in words too, so that nothing depends on the colour
  const element = h('a', { class: ['cal__chip', `cal__chip--${lookOf(entry)}`], href: `#/bookings/${entry.bookingId}`, tabindex: '-1' },
    // The chip says what and for whom (staff look for a name); the booking number is in the tooltip and the day list.
    icon(iconName), h('span', null, entry.kind === 'event' ? words : `${isDraft(entry) ? 'Draft: ' : ''}${verbOf(entry)} ${entry.customerName}`));
  attachTooltip(element, `${words}\n${entry.customerName}, ${entry.customerPhone}${entry.venue ? `\n${entry.venue}` : ''}`);
  return element;
}

function openDay(date, entries) {
  const groups = Object.entries(KINDS).map(([kind, spec]) => [spec, entries.filter((entry) => entry.kind === kind)]).filter(([, rows]) => rows.length > 0);
  const drawer = openDrawer({
    title: formatDateWithDay(date),
    body: groups.length === 0 ? emptyState({ icon: 'calendar-days', title: 'Nothing on this day' }) : h('div', { class: 'stack' }, groups.map(([spec, rows]) => h('section', null,
      h('h3', { class: 'day-list__title' }, spec.title),
      h('ul', { class: 'day-list' }, rows.map((entry) => h('li', null, icon(spec.icon),
        h('span', { class: 'cell-stack' },
          h('strong', null, entry.kind === 'event' ? spec.text(entry) : entry.eventName),
          h('span', null, `${entry.customerName}, ${entry.customerPhone}`),
          h('small', null, [entry.ref, spec.units(entry), entry.venue].filter(Boolean).join(', ')),
          isDraft(entry) ? h('span', null, statusLabel('booking', 'draft')) : entry.isOverdue ? h('span', null, statusPill('Overdue', 'danger')) : null),
        h('a', { class: 'btn btn--secondary btn--sm', href: `#/bookings/${entry.bookingId}`, 'aria-label': `Open ${entry.ref}`, onClick: () => drawer.close() }, 'Open'))))))),
    footer: [button({ label: 'Close', onClick: () => drawer.close() })],
  });
}

async function mountCalendar(ctx) {
  const { state } = ctx;
  state.show ??= { event: true, dispatch: true, collect: true, draft: true };
  state.date ??= session.today; // the day that the arrow keys start from; its month is the one shown
  let entries = [];
  let latest = 0;
  let fits = 3;

  const title = h('div', { class: 'cal-bar__month', 'aria-live': 'polite' });
  const note = h('span', { class: 'cal-bar__note' });
  const host = h('div', { class: 'cal-host' });
  const shown = () => entries.filter((entry) => state.show[entry.kind] && (state.show.draft || !isDraft(entry)));
  const onDay = (date) => shown().filter((entry) => entry.date === date);

  function move(date, { focus = false } = {}) {
    const isSameMonth = monthOf(date) === monthOf(state.date);
    state.date = date;
    if (isSameMonth) paint({ focus });
    else load({ focus });
  }
  const changeMonth = (by, options) => {
    const month = addMonths(monthOf(state.date), by);
    move(month === monthOf(session.today) ? session.today : monthStart(month), options);
  };

  function dayCell(date, month) {
    const day = onDay(date);
    const visible = day.length > fits ? day.slice(0, Math.max(fits - 1, 0)) : day;
    const open = () => openDay(date, onDay(date));
    const name = `${formatDateWithDay(date)}${date === session.today ? ', today' : ''}, ${day.length === 0 ? 'nothing booked' : `${day.length} booked`}`;
    return h('div', {
      class: ['cal__day', monthOf(date) === month ? '' : 'is-outside', date === session.today ? 'is-today' : ''], role: 'gridcell', 'data-date': date,
      tabindex: date === state.date ? '0' : '-1', 'aria-label': name,
    },
    h('button', { class: 'cal__number', type: 'button', tabindex: '-1', 'aria-label': `Open ${formatDateWithDay(date)}`, onClick: open }, String(Number(date.slice(8)))),
    visible.map(chip),
    day.length > visible.length ? h('button', { class: 'cal__more', type: 'button', tabindex: '-1', onClick: open }, `+${day.length - visible.length} more`) : null);
  }

  function paint({ focus = false } = {}) {
    const month = monthOf(state.date);
    title.textContent = formatMonth(month);
    note.textContent = shown().some((entry) => monthOf(entry.date) === month) ? '' : `Nothing booked in ${formatMonth(month)}.`;
    const grid = h('div', { class: 'cal', role: 'grid', 'aria-label': `Calendar, ${formatMonth(month)}` },
      h('div', { class: 'cal__head', role: 'row' }, DAY_NAMES.map((name) => h('span', { role: 'columnheader' }, name))),
      weeksOf(month).map((week) => h('div', { class: 'cal__week', role: 'row' }, week.map((date) => dayCell(date, month)))));
    grid.addEventListener('keydown', onKey);
    host.replaceChildren(grid);
    if (focus) host.querySelector(`[data-date="${state.date}"]`)?.focus();
    measure();
  }

  /** As many chips as the height of a week allows, so that a tall screen shows more. */
  function measure() {
    const week = host.querySelector('.cal__week');
    if (!week) return;
    const next = Math.max(1, Math.floor((week.clientHeight - DAY_NUMBER_HEIGHT) / CHIP_HEIGHT));
    if (next !== fits) { fits = next; paint({ focus: host.contains(document.activeElement) }); }
  }

  function onKey(event) {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!event.target.classList.contains('cal__day')) return;
    if (steps[event.key]) move(addDays(state.date, steps[event.key]), { focus: true });
    else if (event.key === 'PageUp' || event.key === 'PageDown') changeMonth(event.key === 'PageUp' ? -1 : 1, { focus: true });
    else if (event.key === 'Enter') openDay(state.date, onDay(state.date));
    else return;
    event.preventDefault();
  }

  async function load({ focus = false, silent = false } = {}) {
    const mine = (latest += 1);
    const weeks = weeksOf(monthOf(state.date));
    title.textContent = formatMonth(monthOf(state.date));
    if (!silent && !focus) host.replaceChildren(skeleton({ rows: 8, label: 'Loading the calendar' }));
    try {
      const result = await api.bookings.calendar({ from: weeks[0][0], to: weeks.at(-1)[6] });
      if (mine !== latest || !ctx.isCurrent()) return;
      entries = result;
      paint({ focus });
    } catch (error) {
      if (mine !== latest || !ctx.isCurrent()) return;
      note.textContent = '';
      host.replaceChildren(errorState({ title: 'Could not load the calendar', details: detailsOf(error), onRetry: () => load() }));
    }
  }

  const toggles = [...Object.entries(KINDS).map(([key, spec]) => [key, spec.title]), ['draft', 'Show drafts']].map(([key, label]) => {
    const field = checkField({ name: key, label, checked: state.show[key] });
    field.onChange(() => { if (state.show[key] !== field.get()) { state.show[key] = field.get(); paint(); } });
    return field.el;
  });

  ctx.setHeader({ title: 'Calendar', actions: [button({ label: 'New booking', icon: 'plus', variant: 'primary', title: 'New booking (Ctrl+N)', onClick: () => ctx.navigate('/bookings/new') })] });
  ctx.shortcuts.set('new', () => ctx.navigate('/bookings/new'));
  ctx.main.replaceChildren(h('div', { class: 'list-page' },
    h('div', { class: 'cal-bar' },
      h('div', { class: 'cal-bar__nav' },
        iconButton({ icon: 'chevron-left', label: 'Previous month', onClick: () => changeMonth(-1) }), title,
        iconButton({ icon: 'chevron-right', label: 'Next month', onClick: () => changeMonth(1) }),
        button({ label: 'Today', size: 'sm', onClick: () => move(session.today) })),
      toggles, note),
    host));

  const resizing = new ResizeObserver(() => measure());
  resizing.observe(host);
  ctx.on('data-changed', () => load({ silent: true }));
  ctx.on('day-changed', () => load({ silent: true }));
  await load();
  return () => resizing.disconnect();
}

export const routes = [{ path: '/calendar', title: 'Calendar', mount: mountCalendar }];
