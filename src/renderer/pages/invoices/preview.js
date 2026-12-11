/**
 * Invoice preview (SCREENS 17): exactly what would be printed now, before a number is given. Opening it changes nothing.
 * `?replaces=ID` previews the revised invoice, `?supplements=ID` the supplementary one. Issuing sends the fingerprint of what
 * staff saw, so a booking that changed in the meantime is refused and nothing is issued (F-04, PC-24).
 */
import { banner, focusBanner } from '../../components/banner.js';
import { button, setBusy } from '../../components/buttons.js';
import { panel, definitionList } from '../../components/panel.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { api, detailsOf, messageOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { money } from '../../lib/format.js';
import { balanceSentence } from '../bookings/shared.js';
import { openReviseDialog, issueWithConfirm } from './dialogs.js';
import { noticeSlot } from '../../components/notices.js';
import { documentFrame, pdfButton, printButton } from './document.js';

export async function mountPreview(ctx) {
  const bookingId = Number(ctx.params.bookingId);
  const replacesId = ctx.query.replaces ? Number(ctx.query.replaces) : undefined;
  const supplementsId = ctx.query.supplements ? Number(ctx.query.supplements) : undefined;
  const input = { bookingId, ...(replacesId ? { replacesId } : {}), ...(supplementsId ? { supplementsId } : {}) };
  const source = { kind: 'invoice_preview', ...input };
  const notices = noticeSlot();
  const frame = documentFrame(source, { label: 'invoice preview' });
  let preview = null;
  let problemsEl = null;
  const crumbs = (label) => [{ label: 'Invoices', href: '#/invoices' }, { label }];
  ctx.setHeader({ title: 'Invoice preview', breadcrumbs: crumbs('...') });
  ctx.main.replaceChildren(skeleton({ rows: 8, label: 'Loading the preview' }));

  async function load() {
    try {
      preview = await api.invoices.preview(input);
    } catch (error) {
      if (!ctx.isCurrent()) return;
      ctx.setHeader({ title: 'Invoice preview', breadcrumbs: crumbs('Not available') });
      ctx.main.replaceChildren(h('div', { class: 'stretch' }, ['NOT_FOUND', 'INVALID_STATE'].includes(error.code)
        ? emptyState({ icon: 'file-text', title: error.code === 'NOT_FOUND' ? 'This booking or invoice could not be found' : 'No invoice can be made yet', text: messageOf(error), action: { label: 'Back to invoices', onClick: () => ctx.navigate('/invoices') } })
        : errorState({ title: 'Could not load the preview', details: detailsOf(error), onRetry: load })));
      return;
    }
    if (ctx.isCurrent()) paint();
  }

  const related = () => preview.snapshot.related;
  const base = () => (related() ? { id: replacesId ?? supplementsId, number: related().number } : null);

  async function issue(trigger) {
    notices.clear();
    if (preview.missingDetails.length > 0) { focusBanner(problemsEl); return; }
    setBusy(trigger, true, 'Issuing...');
    try {
      const done = supplementsId
        ? await issueWithConfirm({ bookingId, fingerprint: preview.fingerprint, supplementsInvoice: base() })
        : await issueWithConfirm({ bookingId, fingerprint: preview.fingerprint });
      if (done) ctx.navigate(`/invoices/${done.id}?issued=1`);
    } catch (error) {
      notices.show('danger', 'Not issued.', messageOf(error), error.code === 'PREVIEW_OUTDATED' ? { label: 'Reload preview', onClick: reload } : undefined);
    } finally {
      setBusy(trigger, false);
    }
  }

  function reload() { notices.clear(); load(); }

  function paint() {
    const { snapshot } = preview;
    ctx.setHeader({ title: `Invoice preview for ${preview.bookingRef}`, breadcrumbs: crumbs(`Preview ${preview.bookingRef}`) });
    const issueLabel = replacesId ? `Void ${related().number} and issue a new one` : supplementsId ? 'Issue supplementary invoice' : 'Issue invoice';
    const primary = button({
      label: issueLabel, icon: 'file-text', variant: 'primary', size: 'lg',
      onClick: () => (replacesId ? openReviseDialog({ invoice: base(), fingerprint: preview.fingerprint, onSaved: (done) => ctx.navigate(`/invoices/${done.id}?issued=1`) }) : issue(primary)),
    });
    const missing = preview.missingDetails;
    problemsEl = missing.length > 0
      ? banner({ tone: 'danger', title: 'Cannot issue yet.', text: `Not set yet: ${new Intl.ListFormat('en-GB').format(missing)}. Add ${missing.length > 1 ? 'them' : 'it'} in Settings, then come back.`, action: { label: 'Open Settings', onClick: () => ctx.navigate('/settings') } })
      : null;
    ctx.main.replaceChildren(...[
      notices.el,
      banner({ tone: 'info', title: 'Preview.', text: replacesId ? `This invoice has no number yet. It would replace ${related().number}, which is voided when you issue it.` : supplementsId ? `This invoice has no number yet. It adds the charges made after ${related().number}.` : 'This invoice has no number yet. The number is given when you issue it.' }),
      problemsEl,
      h('div', { class: 'preview-cols' },
        h('div', { class: 'stack preview-tools' },
          panel({
            title: 'This invoice', body: definitionList([
              ['Booking', h('a', { href: `#/bookings/${bookingId}` }, preview.bookingRef)], ['Customer', snapshot.customer.name],
              ['Invoice total', h('strong', null, money(snapshot.totalCents))], ['Received so far', money(snapshot.receivedCents)], ['Now', balanceSentence(snapshot.balanceCents)],
            ], { stacked: true }),
          }),
          h('div', { class: 'stack stack--tight' }, primary,
            h('div', { class: 'row' }, printButton(source, notices), pdfButton(source, notices)),
            button({ label: 'Back to booking', onClick: () => ctx.navigate(`/bookings/${bookingId}`) })),
          h('p', { class: 'form-note' }, 'An invoice is not a payment. It does not change what the customer has paid. Record payments on the booking.')),
        frame.host),
    ].filter(Boolean));
    frame.load();
    primary.focus({ preventScroll: true });
  }

  ctx.on('data-changed', () => {
    if (preview) notices.show('warning', 'The booking changed.', 'Reload to see the latest.', { label: 'Reload preview', onClick: reload });
  });
  await load();
}
