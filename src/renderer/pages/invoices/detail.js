/**
 * One issued invoice (SCREENS 17): the stored document and what can be done next. The document is read from the stored text,
 * so it is the same today as on the day it was issued (F-04). Changing it means void, revise or supplement.
 */
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openMenu } from '../../components/menu.js';
import { definitionList, panel } from '../../components/panel.js';
import { emptyState, errorState, skeleton } from '../../components/states.js';
import { statusLabel } from '../../components/status.js';
import { api, detailsOf } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { formatDate, formatTimestamp, money } from '../../lib/format.js';
import { ADJUSTMENT_TEXT, balanceSentence, isCreditEntry } from '../bookings/shared.js';
import { openVoidDialog } from './dialogs.js';
import { noticeSlot } from '../../components/notices.js';
import { documentFrame, pdfButton, printButton } from './document.js';


export async function mountInvoice(ctx) {
  const id = Number(ctx.params.id);
  const notices = noticeSlot();
  const source = { kind: 'invoice', id };
  const frame = documentFrame(source, { label: 'invoice' });
  let invoice = null;
  const crumbs = (label) => [{ label: 'Invoices', href: '#/invoices' }, { label }];
  ctx.setHeader({ title: 'Invoice', breadcrumbs: crumbs('...') });
  ctx.main.replaceChildren(skeleton({ rows: 8, label: 'Loading the invoice' }));

  async function load() {
    try {
      invoice = await api.invoices.get({ id });
    } catch (error) {
      if (!ctx.isCurrent()) return;
      ctx.setHeader({ title: 'Invoice', breadcrumbs: crumbs('Not found') });
      ctx.main.replaceChildren(h('div', { class: 'stretch' }, error.code === 'NOT_FOUND'
        ? emptyState({ icon: 'file-text', title: 'This invoice could not be found', action: { label: 'Back to invoices', onClick: () => ctx.navigate('/invoices') } })
        : errorState({ title: 'Could not load this invoice', details: detailsOf(error), onRetry: load })));
      return;
    }
    if (ctx.isCurrent()) paint();
  }

  const previewPath = (key) => `/invoices/preview/${invoice.bookingId}?${key}=${invoice.id}`;
  const menu = () => [
    ...(invoice.kind === 'standard' ? [
      { label: 'Add supplementary invoice', icon: 'plus', onSelect: () => ctx.navigate(previewPath('supplements')) },
      { label: 'Revise invoice', icon: 'pencil', onSelect: () => ctx.navigate(previewPath('replaces')) }] : []),
    { separator: true },
    { label: 'Void invoice', icon: 'x', danger: true, onSelect: () => openVoidDialog({ invoice, onSaved: load }) },
  ];

  function paintHeader() {
    const more = button({ label: 'More', icon: 'ellipsis', 'aria-haspopup': 'menu', onClick: () => openMenu(more, menu(), { align: 'end', label: 'More invoice actions' }) });
    ctx.setHeader({
      title: invoice.number, breadcrumbs: crumbs(invoice.number),
      statusRow: h('div', { class: 'status-facts' }, statusLabel('invoice', invoice.isVoid ? 'void' : invoice.invoiceStatus === 'outdated' ? 'outdated' : 'issued'),
        invoice.kind === 'supplementary' ? h('span', { class: 'is-muted' }, `Adds to ${invoice.relatedNumber}`) : null),
      actions: [...(invoice.isVoid ? [] : [more]), button({ label: 'Back to booking', onClick: () => ctx.navigate(`/bookings/${invoice.bookingId}`) }), pdfButton(source, notices), printButton(source, notices)],
    });
  }

  const sinceIssue = () => (invoice.newCharges.length === 0 ? null : banner({
    tone: 'info', title: 'New charges since this invoice.',
    text: 'These are not on any invoice yet. Add a supplementary invoice, or revise this one.',
    children: [h('ul', null, invoice.newCharges.map((entry) => h('li', null, `${formatDate(entry.entryDate)}: ${ADJUSTMENT_TEXT[entry.type] ?? entry.type}${entry.description ? `, ${entry.description}` : ''}, ${isCreditEntry(entry) ? 'less ' : ''}${money(entry.amountCents)}`)))],
  }));

  function paint() {
    paintHeader();
    const link = (number, to) => h('a', { href: `#/invoices/${to}` }, number);
    ctx.main.replaceChildren(...[
      notices.el,
      ctx.query.issued ? banner({ tone: 'success', title: `${invoice.number} issued.`, text: 'Print it or save it as a PDF now. It can no longer be edited. An invoice is not a payment: record payments on the booking.', dismissible: true }) : null,
      invoice.isVoid ? banner({
        tone: 'warning', title: `${invoice.number} is void.`,
        text: `Voided on ${formatTimestamp(invoice.voidedAt)} by ${invoice.voidedBy}. Reason: ${invoice.voidReason}. Payments are not affected.${invoice.replacedByNumber ? ` Replaced by ${invoice.replacedByNumber}.` : ''}`,
      }) : null,
      !invoice.isIntact ? banner({ tone: 'danger', title: 'This invoice does not match what was stored when it was issued.', text: 'Do not use it. Tell TriVista Labs and restore a backup if needed.' }) : null,
      !invoice.isVoid && invoice.invoiceStatus === 'outdated' ? banner({ tone: 'warning', title: 'The booking changed after this invoice was issued.', text: 'Revise the invoice, or add a supplementary invoice for new charges.' }) : null,
      sinceIssue(),
      h('div', { class: 'preview-cols' },
        h('div', { class: 'stack preview-tools' }, panel({
          title: 'Invoice', body: definitionList([
            ['Booking', h('a', { href: `#/bookings/${invoice.bookingId}` }, invoice.bookingRef)], ['Customer', invoice.snapshot.customer.name],
            ['Issued', `${formatDate(invoice.issueDate)} by ${invoice.operator}`],
            ['Kind', invoice.kind === 'supplementary' ? h('span', null, 'Supplementary, adds to ', link(invoice.relatedNumber, invoice.relatedInvoiceId)) : invoice.relatedNumber ? h('span', null, 'Replaces ', link(invoice.relatedNumber, invoice.relatedInvoiceId)) : 'Invoice'],
            ['Invoice total', h('strong', null, money(invoice.totalCents))],
            ['Received (booking)', money(invoice.receivedCents)], ['Booking balance', balanceSentence(invoice.outstandingCents)],
          ], { stacked: true }),
        }), h('p', { class: 'form-note' }, 'An invoice is not a payment. Received money and the balance belong to the booking, and change only when you record a payment.')),
        frame.host),
    ].filter(Boolean));
    frame.load();
  }

  ctx.on('data-changed', load);
  await load();
}
