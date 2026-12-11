/**
 * The page frame of Send out and Collect back (SCREENS 10, 11): who and when, the lines, one save.
 * Everything that is allowed, still to send or still out comes from `rentals:worksheet`. The page keeps what was typed
 * when the main process refuses a quantity, and shows the refusal beside the line it is about (I-07, I-08).
 */
import { daysBetween, toBusinessTime } from '/shared/dates.js';
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { dateField, selectField, textareaField, textField } from '../../components/fields.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { toast } from '../../components/toast.js';
import { api, ApiError, detailsOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { createForm } from '../../lib/form.js';
import { formatDate, formatDateWithDay, pluralize } from '../../lib/format.js';
import { session } from '../../lib/session.js';
import { noticeSlot } from '../../components/notices.js';
import { openNoteDialog } from '../invoices/document.js';
import { tripSection } from './trips.js';
import { makeDispatchKind } from './dispatch.js';
import { makeReturnKind } from './returns.js';

const SPECS = {
  dispatch: { listPath: '/rentals/dispatch', listLabel: 'Send out', verb: 'Send out', save: 'Send out these items', make: makeDispatchKind },
  return: { listPath: '/rentals/returns', listLabel: 'Collect back', verb: 'Collect back', save: 'Record collection', make: makeReturnKind },
};

const nowTime = () => toBusinessTime(new Date());
/** A trip dated this many days before the planned day gets a notice. */
const EARLY_DAYS = 3;
const TIME_SHAPE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A staff name from the list, or someone else typed in. Saved as plain text on the trip. */
function personFields(label) {
  const names = session.operators.map((operator) => ({ value: operator.name, label: operator.name }));
  const person = selectField({ name: 'person', label, optional: true, placeholder: 'Not recorded', options: [...names, { value: '__other', label: 'Someone else...' }] });
  const other = textField({ name: 'otherPerson', label: 'Name', maxLength: 120, validate: (value) => (person.get() === '__other' && value.trim() === '' ? 'Name is missing. Type who it was.' : null) });
  const sync = () => { other.el.hidden = person.get() !== '__other'; };
  person.onChange(sync);
  sync();
  return { person, other, resolve: (values) => (values.person === '__other' ? values.otherPerson.trim() : values.person) };
}

/** Maps "lines.2.quantity" from the main process to the field of the third line that was sent. */
function remapRefusal(error, order) {
  if (!(error instanceof ApiError) || !error.details?.fields) return error;
  const fields = {};
  for (const [key, message] of Object.entries(error.details.fields)) {
    const [, index, name] = /^lines\.(\d+)\.?(\w*)$/.exec(key) ?? [];
    const target = index === undefined ? key : order[Number(index)]?.[name || Object.keys(order[Number(index)] ?? {})[0]];
    fields[target ?? key] = message;
  }
  return new ApiError({ code: error.code, message: error.message, details: { ...error.details, fields } });
}

const fact = (label, value) => h('div', { class: 'sheet-fact' }, h('span', null, label), h('strong', null, value));

export async function mountSheet(ctx, kindName) {
  const spec = SPECS[kindName];
  const bookingId = Number(ctx.params.bookingId);
  const notices = noticeSlot();
  let data = null;
  let form = null;
  let lastTrip = null;
  const crumbs = (label) => [{ label: spec.listLabel, href: `#${spec.listPath}` }, { label }];
  ctx.guard(() => form?.isDirty() ?? false);
  ctx.setHeader({ title: spec.verb, breadcrumbs: crumbs('...') });
  ctx.main.replaceChildren(skeleton({ rows: 8, label: 'Loading the booking' }));

  async function load() {
    try {
      data = await api.rentals.worksheet({ bookingId });
    } catch (error) {
      if (!ctx.isCurrent()) return;
      ctx.setHeader({ title: spec.verb, breadcrumbs: crumbs('Not found') });
      ctx.main.replaceChildren(h('div', { class: 'stretch' }, error.code === 'NOT_FOUND'
        ? emptyState({ icon: 'clipboard-list', title: 'This booking could not be found', action: { label: `Back to ${spec.listLabel}`, onClick: () => ctx.navigate(spec.listPath) } })
        : errorState({ title: 'Could not load this booking', details: detailsOf(error), onRetry: load })));
      return;
    }
    if (ctx.isCurrent()) paint();
  }

  /** Why the form is not offered. The main process refuses anyway: this says it first. */
  function whyNot() {
    const { booking, actions } = data;
    if (kindName === 'dispatch') {
      if (booking.status === 'draft') return ['warning', `${booking.ref} is a draft.`, 'Confirm the booking before sending out equipment.'];
      if (booking.status === 'cancelled') return ['danger', `${booking.ref} is cancelled.`, 'Equipment cannot be sent out for a cancelled booking.'];
      if (booking.status === 'completed') return ['info', `${booking.ref} is completed.`, 'Open it again before sending more equipment.'];
      if (!actions.dispatch) return ['info', 'Everything has been sent out.', `Nothing is left to send for ${booking.ref}.`];
    } else if (!actions.collect) {
      return ['info', `Nothing is out for ${booking.ref}.`, booking.status === 'draft' ? 'It is a draft, so nothing was sent.' : 'Everything that was sent has been collected.'];
    }
    return null;
  }

  function header() {
    const { booking } = data;
    ctx.setHeader({
      title: `${spec.verb} for ${booking.ref}  ${booking.eventName}`, breadcrumbs: crumbs(booking.ref),
      actions: [
        ...(kindName === 'dispatch' && lastTrip ? [button({ label: 'Print dispatch note', icon: 'printer', onClick: () => openNoteDialog(lastTrip.tripId, lastTrip.ref) })] : []),
        button({ label: 'Back to booking', onClick: () => ctx.navigate(`/bookings/${bookingId}`) }),
      ],
    });
  }

  const facts = () => h('div', { class: 'sheet-facts' },
    fact('Customer', data.booking.customerName), fact('Phone', data.booking.customerPhone || 'Not set'),
    fact('Event', formatDateWithDay(data.booking.eventDate)),
    fact(kindName === 'dispatch' ? 'Send out on' : 'Collect on', formatDate(kindName === 'dispatch' ? data.booking.dispatchDate : data.booking.returnDate)),
    fact(kindName === 'dispatch' ? 'Still to send' : 'Still out', pluralize(kindName === 'dispatch' ? data.booking.remainingQty : data.booking.outQty, 'unit')));

  function buildForm() {
    const when = dateField({ name: 'tripDate', label: 'Date', value: session.today, required: 'Date is missing. Choose the day it happened.' });
    const time = textField({ name: 'tripTime', label: 'Time', value: nowTime(), optional: true, maxLength: 5, placeholder: '14:30 (24 hour)', validate: (value) => (value.trim() !== '' && !TIME_SHAPE.test(value.trim()) ? 'Write the time like 14:30, or leave it empty.' : null) });
    const who = personFields(kindName === 'dispatch' ? 'Sent by' : 'Collected by');
    const notes = textareaField({ name: 'notes', label: 'Notes', optional: true, rows: 2, maxLength: 400 });
    // A hint only, never a block: the trip may really be early. The date the booking planned comes from the main process.
    const planned = kindName === 'dispatch' ? data.booking.dispatchDate : data.booking.returnDate;
    const early = h('p', { class: 'field-note is-warn sheet-early', role: 'status', hidden: true });
    const paintEarly = () => {
      const chosen = when.get();
      const isEarly = Boolean(chosen && planned && daysBetween(chosen, planned) > EARLY_DAYS);
      early.hidden = !isEarly;
      early.textContent = isEarly ? `This trip is dated ${formatDate(chosen)}, but this booking ${kindName === 'dispatch' ? 'goes out' : 'is collected'} on ${formatDate(planned)}. Change the date if it is not right.` : '';
    };
    when.onChange(paintEarly);
    paintEarly();
    const kind = spec.make({ data, ctx });
    const fields = { tripDate: when, tripTime: time, person: who.person, otherPerson: who.other, ...kind.headerFields, notes, ...kind.lineFields };
    form = createForm({
      fields, title: 'Trip', summary: true, busyLabel: 'Saving...',
      validate: (values) => ({
        ...(values.tripDate > session.today ? { tripDate: 'This date is in the future. Choose today or an earlier day.' } : {}), ...kind.validate(values),
      }),
      submit: async (values, requestId) => {
        try {
          return await kind.send({ requestId, bookingId, tripDate: values.tripDate, tripTime: values.tripTime.trim() || null, responsiblePerson: who.resolve(values), vehicle: '', notes: values.notes }, values);
        } catch (error) {
          throw remapRefusal(error, kind.order());
        }
      },
      onSaved: async (result) => { lastTrip = result; toast(kind.done(result).toast); notices.clear(); await load(); showAfter(kind.done(result)); },
    });
    const save = button({ label: spec.save, variant: 'primary', type: 'submit', title: 'Ctrl+S' });
    form.setButton(save);
    form.watch();
    const element = h('form', { class: 'sheet-form', novalidate: '', onSubmit: (event) => { event.preventDefault(); form.submit(); } },
      form.slot, early,
      h('div', { class: 'sheet-head' }, when.el, time.el, who.person.el, who.other.el, ...kind.headerEls, h('div', { class: 'sheet-notes' }, notes.el)),
      kind.tools.length > 0 ? h('div', { class: 'sheet-tools' }, kind.tools) : null, kind.table,
      h('div', { class: 'sheet-foot' }, save, button({ label: 'Close', onClick: () => ctx.navigate(spec.listPath) })));
    form.bindKeys(element);
    ctx.shortcuts.set('save', () => form.submit());
    return element;
  }

  /** What was and was not done, kept on the page until staff move on. */
  function showAfter({ banners }) {
    notices.el.replaceChildren(...banners.map(({ tone, title, text, action }) => banner({ tone, title, text, action, dismissible: true })));
  }

  function paint() {
    header();
    const blocked = whyNot();
    const keep = notices.el;
    const note = blocked ? banner({ tone: blocked[0], title: blocked[1], text: blocked[2] }) : null;
    ctx.main.replaceChildren(...[keep, note, facts(), blocked ? null : buildForm(), tripSection({ kind: kindName, data })].filter(Boolean));
    ctx.restoreScroll();
  }

  ctx.on('data-changed', () => {
    if (form?.isDirty()) notices.show('info', 'This booking changed.', 'What you typed is kept. Save, or close this page to see the latest.', { label: 'Reload', onClick: () => { form.markClean(); load(); } });
    else load();
  });
  await load();
}

