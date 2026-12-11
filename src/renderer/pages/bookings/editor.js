/**
 * The booking editor (SCREENS section 6): new booking, draft and confirmed booking in four steps that may be
 * visited in any order, with the running total and the stock in view.
 *
 * The main process prices and checks everything through `bookings:quote`, so the summary and the saved booking
 * cannot disagree. Here are only the flow, the messages and the order of calls.
 */
import { banner, focusBanner } from '../../components/banner.js';
import { button, setBusy } from '../../components/buttons.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { statusLabel, statusPill } from '../../components/status.js';
import { stepper } from '../../components/stepper.js';
import { toast } from '../../components/toast.js';
import { api, detailsOf, messageOf, newRequestId } from '../../lib/api.js';
import { debounce, h } from '../../lib/dom.js';
import { formatDateRange, formatDateWithDay, formatTime, pluralize } from '../../lib/format.js';
import { refreshGuard } from '../../lib/guard.js';
import { openPaymentDialog } from '../payments/dialogs.js';
import { createEquipmentStep } from './editor-equipment.js';
import { createFoodStep } from './editor-food.js';
import { contentText, createEventStep, createReviewStep, totalsTable } from './editor-steps.js';
import { estimateList } from './shared.js';
import { openShortageDialog } from './shortage-dialog.js';

const STEPS = [
  { id: 'event', label: 'Customer & event' }, { id: 'food', label: 'Food menu' }, { id: 'equipment', label: 'Equipment' }, { id: 'review', label: 'Price & review' },
];
const BLANK = {
  customer: null, eventName: '', eventDate: null, requiredTime: null, venue: '', guestCount: null, transportRequired: false, transportNote: '', instructions: '', cateringInstructions: '',
  rentalStart: null, rentalEnd: null, dispatchDate: null, returnDate: null, rentals: [], sets: [], menus: [], extras: [], transportChargeCents: 0,
  discountCents: 0, discountBp: null, discountReason: '',
};

/** What the steps start with. A copy takes the content and today's prices, but not the dates, the money or the history. */
function contentOf(booking, customer, { isCopy }) {
  const picked = Object.fromEntries(Object.keys(BLANK).filter((key) => key in booking).map((key) => [key, booking[key]]));
  return {
    ...BLANK, ...picked, customer,
    ...(isCopy ? { eventDate: null, rentalStart: null, rentalEnd: null, dispatchDate: null, returnDate: null, discountCents: 0, discountBp: null, discountReason: '' } : {}),
    // Units booked singly. The rest come with their sets (ADR 0011).
    rentals: booking.rentals.filter((line) => line.quantity > line.setQty)
      .map((line) => ({ ...line, quantity: line.quantity - line.setQty, ...(isCopy ? { unitPriceCents: line.currentPriceCents, dispatchedQty: 0 } : {}) })),
    // A copy takes each set as it is in the catalogue now: its current items and price. An archived set stays
    // on the copy, so the save says "This set is archived", as for an archived item.
    sets: booking.sets.map((set) => (isCopy ? { ...set, unitPriceCents: set.currentPriceCents } : set)),
    menus: booking.menus.map((menu) => ({ ...menu, agreedPriceCents: menu.agreedPriceCents === menu.calculatedPriceCents ? null : menu.agreedPriceCents })),
  };
}

async function loadStart(ctx) {
  const id = ctx.params.id ? Number(ctx.params.id) : null;
  const sourceId = id ?? (Number(ctx.query.copy) || null);
  if (sourceId) {
    const booking = await api.bookings.get({ id: sourceId });
    const customer = await api.customers.get({ id: booking.customerId });
    return { booking: id ? booking : null, initial: contentOf(booking, id || !customer.archivedAt ? customer : null, { isCopy: !id }) };
  }
  const customerId = Number(ctx.query.customer) || null;
  return { booking: null, initial: { ...BLANK, customer: customerId ? await api.customers.get({ id: customerId }) : null } };
}

export async function mountBookingEditor(ctx) {
  const isEdit = Boolean(ctx.params.id);
  const crumbs = (last, ref = null) => [{ label: 'Bookings', href: '#/bookings' }, ...(ref ? [{ label: ref, href: `#/bookings/${record.id}` }] : []), { label: last }];
  ctx.setHeader({ title: isEdit ? 'Edit booking' : 'New booking', breadcrumbs: [{ label: 'Bookings', href: '#/bookings' }, { label: isEdit ? 'Edit' : 'New booking' }] });
  ctx.main.replaceChildren(skeleton({ rows: 8, label: 'Loading the booking' }));

  let start;
  try {
    start = await loadStart(ctx);
  } catch (error) {
    if (!ctx.isCurrent()) return;
    ctx.main.replaceChildren(h('div', { class: 'stretch' }, errorState({ title: 'Could not open the booking', message: messageOf(error), details: detailsOf(error), onRetry: () => ctx.navigate(location.hash) })));
    return;
  }
  if (!ctx.isCurrent()) return;
  const { initial } = start;
  /** The saved booking: null until the first save. Its version proves that nobody changed it in between. */
  let record = start.booking && { id: start.booking.id, ref: start.booking.ref, version: start.booking.version };
  const isAmend = start.booking?.status === 'confirmed';
  if (start.booking && !start.booking.actions.editDraft && !start.booking.actions.amend) {
    ctx.main.replaceChildren(h('div', { class: 'stretch' }, emptyState({
      icon: 'lock', title: `${record.ref} cannot be changed`, text: `It is ${start.booking.status}. You can copy it as a new booking.`, action: { label: 'Open booking', onClick: () => ctx.navigate(`/bookings/${record.id}`) },
    })));
    return;
  }

  // --- Steps ---------------------------------------------------------------------

  let quote = null;
  let quoteNumber = 0;
  let saving = false;
  let attempted = null; // 'save' or 'confirm' after a click that found problems: marks then follow the typing
  let marked = [];
  let reported = null; // the list of problems on the screen
  let lastAttempt = { key: null, requestId: null };
  const messages = h('div');
  const onProblem = (error) => showMessage({ title: 'Not done.', text: messageOf(error) });
  const later = debounce(() => refreshQuote(), 300);
  const changed = () => { later(); refreshGuard(); };
  const steps = {
    event: createEventStep({ initial, changed, onProblem, onEventDate: (date) => steps.equipment?.followEvent(date) }),
    food: createFoodStep({ initial, changed, onProblem }),
    equipment: createEquipmentStep({ initial, changed, bookingId: () => record?.id ?? null, showShortage: () => showShortage(quote.stock.items.filter((item) => item.shortQty > 0)) }),
  };
  steps.review = createReviewStep({ initial, changed, goTo: (id) => goTo(id, { focus: true }), customer: () => steps.event.customer(), discountLocked: isAmend });
  const all = STEPS.map(({ id }) => steps[id]);
  if (initial.eventDate) steps.equipment.followEvent(initial.eventDate);

  const content = (options) => Object.assign({}, ...all.map((step) => step.read(options)));
  const contentKey = () => JSON.stringify(content());
  let baseline = contentKey();
  const isDirty = () => !saving && contentKey() !== baseline;

  let current = STEPS.some((step) => step.id === ctx.query.step) ? ctx.query.step : 'event';
  const progress = stepper({ steps: STEPS, current, label: 'Booking steps', onSelect: (id) => goTo(id) });
  const panels = Object.fromEntries(all.map((step) => [step.id, h('section', { class: 'editor__step', 'aria-label': STEPS.find(({ id }) => id === step.id).label, hidden: step.id !== current }, step.el)]));
  const scroller = h('div', { class: 'editor__scroll' }, messages, Object.values(panels));
  const footer = h('div', { class: 'editor__foot' });
  const summary = h('aside', { class: 'editor__summary', 'aria-label': 'Booking summary' });

  function goTo(id, { focus = false } = {}) {
    current = id;
    for (const [key, element] of Object.entries(panels)) element.hidden = key !== id;
    progress.setCurrent(id);
    scroller.scrollTop = 0;
    paintFooter();
    if (focus) steps[id].focus();
  }

  // --- Buttons -------------------------------------------------------------------

  const saveDraft = () => save({ confirm: false });
  const finish = () => save({ confirm: true });
  const mainLabel = isAmend ? 'Save changes' : 'Confirm booking';
  let buttons = [];
  const track = (element) => { buttons.push(element); return element; };

  function paintHeader() {
    buttons = buttons.filter((element) => footer.contains(element));
    ctx.setHeader({
      title: record ? `Edit ${record.ref}` : 'New booking', breadcrumbs: record ? crumbs('Edit', record.ref) : crumbs('New booking'),
      actions: [track(button(isAmend ? { label: mainLabel, variant: 'primary', title: 'Save changes (Ctrl+S)', onClick: finish } : { label: 'Save draft', title: 'Save draft (Ctrl+S)', onClick: saveDraft }))],
    });
  }

  function paintFooter() {
    const index = STEPS.findIndex((step) => step.id === current);
    const isLast = index === STEPS.length - 1;
    buttons = buttons.filter((element) => !footer.contains(element));
    footer.replaceChildren(
      index > 0 ? button({ label: 'Back', onClick: () => goTo(STEPS[index - 1].id, { focus: true }) }) : '', h('span', { class: 'spacer' }),
      ...(isLast
        ? [isAmend ? '' : track(button({ label: 'Save draft', onClick: saveDraft })), track(button({ label: mainLabel, icon: 'check', variant: 'primary', size: 'lg', onClick: finish }))]
        : [button({ label: `Next: ${STEPS[index + 1].label}`, variant: 'primary', onClick: () => goTo(STEPS[index + 1].id, { focus: true }) })]),
    );
  }

  // --- Summary and checks ----------------------------------------------------------

  async function refreshQuote() {
    later.cancel();
    const mine = (quoteNumber += 1);
    try {
      const result = await api.bookings.quote({ ...(record ? { id: record.id } : {}), ...content({ lenient: true }) });
      if (mine !== quoteNumber || !ctx.isCurrent()) return;
      quote = result;
      for (const step of all) step.apply(quote);
      paintSummary();
      if (attempted) followProblems();
      paintProgress();
    } catch (error) {
      if (mine === quoteNumber && ctx.isCurrent()) paintSummary(messageOf(error));
    }
  }

  const stockLabel = () => {
    const short = quote.stock.items.filter((item) => item.shortQty > 0).length;
    return {
      not_needed: () => h('span', { class: 'is-muted' }, 'No equipment'), not_checked: () => statusPill('Not checked: choose the days', 'neutral'),
      enough: () => statusPill('Enough stock', 'success'), short: () => statusPill(`${pluralize(short, 'item')} short`, 'danger'),
    }[quote.stock.status]();
  };

  function paintSummary(problem = null) {
    const customer = steps.event.customer();
    const jump = (text, step) => h('button', { class: 'link-button', type: 'button', onClick: () => goTo(step, { focus: true }) }, text);
    const { header } = quote ?? { header: null };
    summary.replaceChildren(
      h('div', { class: 'editor__summary-head' }, h('h2', null, record?.ref ?? 'New booking'), statusLabel('booking', isAmend ? start.booking.displayStatus : 'draft')),
      customer ? h('p', null, h('strong', null, customer.name), h('br'), customer.phone) : h('p', { class: 'is-muted' }, 'No customer yet'),
      header?.eventDate ? h('p', null, header.eventName || 'Event', h('br'), formatDateWithDay(header.eventDate), header.requiredTime ? `, ${formatTime(header.requiredTime)}` : '') : h('p', { class: 'is-muted' }, 'No event date yet'),
      ...(quote ? [
        h('p', null, jump(contentText.food(quote.menus), 'food'), h('br'), jump(contentText.equipment(quote.rentals), 'equipment'), quote.rentals.length > 0 && header.dispatchDate ? [h('br'), formatDateRange(header.dispatchDate, header.returnDate)] : ''),
        totalsTable(quote.pricing), h('p', { class: 'row' }, h('span', null, 'Stock'), stockLabel()),
        ...quote.warnings.map((warning) => banner({ tone: 'warning', text: warning.message })),
        quote.menus.length > 0 ? h('details', { class: 'estimate' }, h('summary', null, 'Estimated food profit (internal)'), estimateList(quote.pricing.cateringEstimate, quote.pricing.cateringTotalCents)) : '',
        all.every((step) => step.isComplete()) ? '' : h('p', { class: 'form-note' }, 'Lines without a quantity or an amount are not in this total yet.'),
      ] : []),
      problem ? banner({ tone: 'danger', title: 'The total is not up to date.', text: problem }) : '',
    );
  }

  /** What is typed wrong comes first. The booking rules are asked only for complete lines, so their positions match. */
  function findProblems(purpose) {
    const local = all.flatMap((step) => step.problems());
    if (local.length > 0) return local;
    return (quote?.problems ?? []).filter((problem) => purpose === 'confirm' || problem.blocks === 'save');
  }

  function mark(problems) {
    for (const field of marked) field.setError(null);
    marked = problems.map((problem) => { const field = steps[problem.step].locate(problem.field); field.setError(problem.message); return field; });
    return problems;
  }

  function paintProgress() {
    const problems = attempted ? findProblems(attempted) : [];
    const open = new Set(quote.problems.map((problem) => problem.step));
    const filled = { event: true, food: quote.menus.length > 0, equipment: quote.rentals.length > 0, review: false };
    // A shortage is not an error (staff may go ahead), but a tick would say all is well.
    const warned = { equipment: quote.stock.status === 'short' };
    for (const { id } of STEPS) {
      progress.setState(id, problems.some((problem) => problem.step === id) ? 'error' : warned[id] ? 'warning' : filled[id] && !open.has(id) && steps[id].isComplete() ? 'complete' : '');
    }
  }

  function showMessage({ tone = 'danger', ...options }) {
    const element = banner({ tone, dismissible: true, ...options });
    messages.replaceChildren(element);
    focusBanner(element);
  }

  const problemList = (problems, heading) => banner({
    tone: 'danger', dismissible: true, title: `${heading} Fix ${pluralize(problems.length, 'thing')}:`,
    children: [h('ul', null, problems.map((problem) => h('li', null, h('button', {
      class: 'link-button', type: 'button', onClick: () => { goTo(problem.step); steps[problem.step].locate(problem.field).focus(); },
    }, problem.message))))],
  });

  function reportProblems(problems, heading) {
    mark(problems);
    paintProgress();
    const element = problemList(problems, heading);
    messages.replaceChildren(element);
    focusBanner(element);
    reported = { element, heading };
  }

  /** After a refused save the marks and the list follow the typing, so a solved problem does not stay on the screen. */
  function followProblems() {
    const problems = mark(findProblems(attempted));
    if (!reported?.element.isConnected) return;
    const element = problems.length > 0 ? problemList(problems, reported.heading) : null;
    if (element) reported.element.replaceWith(element); else reported.element.remove();
    reported = element && { element, heading: reported.heading };
  }

  // --- Saving ----------------------------------------------------------------------

  async function storeDraft() {
    const input = content();
    const key = JSON.stringify(input);
    if (record && key === baseline) return;
    if (record) {
      const { version } = await api.bookings.updateDraft({ id: record.id, version: record.version, ...input });
      record.version = version;
    } else {
      // The same input keeps its request number, so a second try can never save two bookings (ADR 0009).
      if (lastAttempt.key !== key) lastAttempt = { key, requestId: newRequestId() };
      const { id, ref, version } = await api.bookings.saveDraft({ requestId: lastAttempt.requestId, ...input });
      record = { id, ref, version };
      ctx.rename(`/bookings/${id}/edit`);
      paintHeader();
    }
    baseline = key;
  }

  function leave({ shortItems }) {
    baseline = contentKey();
    saving = false;
    refreshGuard();
    const { id, ref } = record;
    if (isAmend) toast(`${ref} saved.`);
    else if (shortItems > 0) toast(`${ref} confirmed with a shortage. It is listed in Needs attention.`);
    else {
      toast(quote?.rentals.length > 0 ? `${ref} confirmed. Stock is now set aside for it.` : `${ref} confirmed.`, {
        action: { label: 'Record payment', onClick: async () => openPaymentDialog({ booking: await api.bookings.get({ id }) }) },
      });
    }
    return ctx.navigate(`/bookings/${id}`);
  }

  const send = (override) => (isAmend
    ? api.bookings.amend({ id: record.id, version: record.version, override, ...content() })
    : api.bookings.confirm({ id: record.id, version: record.version, override }));

  const showShortage = (items, accept = null) => openShortageDialog({
    items, acceptLabel: isAmend ? 'Save' : 'Confirm', onAccept: accept,
    onChangeQuantity: (item) => { goTo('equipment'); steps.equipment.focusQuantity(item.itemId); }, onChangeDates: () => { goTo('equipment'); steps.equipment.focusDates(); },
  });

  async function save({ confirm }) {
    if (saving) return;
    const heading = isAmend ? 'Changes not saved.' : confirm ? 'Booking not confirmed.' : 'Draft not saved.';
    messages.replaceChildren();
    const busy = buttons.filter((element) => element.isConnected);
    saving = true;
    for (const element of busy) setBusy(element, true);
    try {
      await refreshQuote();
      attempted = confirm ? 'confirm' : 'save';
      const problems = findProblems(attempted);
      if (problems.length > 0) { reportProblems(problems, heading); return; }
      attempted = null;
      mark([]);
      if (!isAmend) await storeDraft();
      if (confirm) await leave(await send(null));
      else { toast(`Draft saved as ${record.ref}.`); await refreshQuote(); }
    } catch (error) {
      if (error.code === 'STOCK_SHORTAGE') showShortage(error.details.items, async (override) => leave(await send(override)));
      else if (error.details?.problems) reportProblems(error.details.problems, heading);
      else showMessage({ title: heading, text: `${messageOf(error)}${error.isStale ? ' Reload to see the latest version. What you typed here is then lost.' : ''}`, action: error.isStale ? { label: 'Reload', onClick: () => { baseline = contentKey(); ctx.navigate(`/bookings/${record.id}/edit`); } } : undefined });
    } finally {
      saving = false;
      for (const element of busy) if (element.isConnected) setBusy(element, false);
      refreshGuard();
    }
  }

  ctx.guard(isDirty);
  ctx.shortcuts.set('save', isAmend ? finish : saveDraft);
  ctx.on('data-changed', () => later());
  paintHeader();
  ctx.main.replaceChildren(h('div', { class: 'editor' }, h('div', { class: 'editor__main' }, progress.el, scroller, footer), summary));
  goTo(current);
  paintSummary();
  await refreshQuote();
  if (!isEdit) steps[current].focus();
  return () => later.cancel();
}
