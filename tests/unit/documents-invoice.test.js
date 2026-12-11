import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, test } from 'node:test';
import { addsUp, invoiceHtml, invoiceView } from '../../src/main/documents/invoice-v1.js';

const line = (section, description, quantity, unitCents, extra = {}) => (
  { section, description, descriptionSi: '', quantity, unitCents, amountCents: quantity * unitCents, adjustmentId: null, ...extra });

/** A stored invoice of every kind of line. Written out, so that it never follows a change in the program. */
const stored = (changes = {}) => ({
  number: 'INV-0007', issueDate: '2026-12-10', templateVersion: 1, kind: 'standard', related: null, currencySymbol: 'LKR',
  business: { name: 'Test Catering', address: '1 Sample Road\nTestville', phone: '011 000 0000', terms: 'Sample terms.', logoHash: 'ab'.repeat(32) },
  customer: { ref: 'CUS-0001', name: 'Test Customer', phone: '077 000 0000', address: '2 Sample Road' },
  booking: { ref: 'BK-0001', eventName: 'Test event', eventDate: '2026-12-12', venue: 'Test Hall', rentalStart: '2026-12-11', rentalEnd: '2026-12-13', isCancelled: false },
  lines: [
    line('catering', 'Lunch plate', 100, 65_000, { details: [{ nameEn: 'Rice', nameSi: '\u0DB6\u0DAD\u0DCA', portions: 2 }, { nameEn: '', nameSi: '\u0DB6\u0DAD\u0DCA', portions: 1 }] }),
    line('rental', 'Plates', 1_200, 2_550, { descriptionSi: '\u0DB4\u0DD2\u0D9F\u0DB1\u0DCA' }),
    line('transport', 'Transport', 1, 350_000), line('extra', 'Setting up', 1, 0), line('replacement', 'Plates (lost)', 2, 45_000),
    line('discount', 'Discount', 1, -10_000), line('credit', 'Plates (found)', 2, -45_000),
  ],
  totalCents: 9_900_000,
  payments: [
    { ref: 'PAY-0001', type: 'payment', entryDate: '2026-12-01', method: 'cash', amountCents: 5_000_000 },
    { ref: 'REF-0001', type: 'refund', entryDate: '2026-12-02', method: 'bank_transfer', amountCents: 1_000_000 },
  ],
  receivedCents: 4_000_000, balanceCents: 5_900_000, bookingChargesCents: 9_900_000, ...changes,
});
const paid = (receivedCents) => stored({
  payments: receivedCents ? [{ ref: 'PAY-0001', type: 'payment', entryDate: '2026-12-01', method: 'cheque', amountCents: receivedCents }] : [],
  receivedCents, balanceCents: 9_900_000 - receivedCents,
});
const last = (view) => [view.totals.at(-1).label, view.totals.at(-1).amount];

describe('invoice layout 1', () => {
  /**
   * F-04: an invoice from last year must look the same today. If this fails, the layout, the page
   * frame, a date or an amount changed. After the first real invoice, put the old result back and
   * add a layout 2. Before that, and only on purpose, store the new value here.
   */
  test('is frozen', () => {
    const since = { date: '2026-12-20', payments: paid(9_900_000).payments, receivedCents: 9_900_000, balanceCents: 0, bookingChargesCents: 9_900_000 };
    const all = [
      invoiceHtml(invoiceView({ snapshot: stored() }, since)),
      invoiceHtml(invoiceView({ snapshot: stored(), isVoid: true, voidedAt: '2026-12-14T20:00:00.000Z', replacedByNumber: 'INV-0008' })),
    ];
    // Changed on purpose on 2026-12-09, before any real invoice: "Payments received by <issue date>" became
    // "Payments received before this invoice" (a payment later that day looked lost).
    assert.equal(createHash('sha256').update(all.join()).digest('hex'), '7608fcebcb4e6733dcf671d15bb685a3d44e912fbc5765a5da0dafd8a3dc4356');
  });

  test('lines keep their order under headings, and single amounts have no quantity', () => {
    const { groups } = invoiceView({ snapshot: stored() });
    assert.deepEqual(groups.map((group) => [group.title, group.lines.map((entry) => [entry.name.en, entry.quantity, entry.unit, entry.amount])]), [
      ['Food', [['Lunch plate', '100', '650.00', '65,000.00']]],
      ['Equipment', [['Plates', '1,200', '25.50', '30,600.00']]],
      ['Other charges', [['Transport', '', '', '3,500.00'], ['Setting up', '', '', '0.00']]],
      ['Lost or damaged equipment', [['Plates (lost)', '2', '450.00', '900.00']]],
      ['Reductions', [['Discount', '', '', '-100.00'], ['Plates (found)', '2', '-450.00', '-900.00']]],
    ]);
  });

  test('payments as they stood at issue, then the balance in words', () => {
    assert.deepEqual(invoiceView({ snapshot: stored() }).totals.map(({ label, amount }) => [label, amount]), [
      ['Total', 'LKR\u00A099,000.00'], ['1 Dec 2026, cash (PAY-0001)', '50,000.00'], ['2 Dec 2026, refund, bank transfer (REF-0001)', '-10,000.00'],
      ['Payments received before this invoice', 'LKR\u00A040,000.00'], ['Balance due', 'LKR\u00A059,000.00'],
    ]);
    assert.deepEqual(last(invoiceView({ snapshot: paid(0) })), ['Balance due', 'LKR\u00A099,000.00']);
    assert.deepEqual(last(invoiceView({ snapshot: paid(9_900_000) })), ['Balance due (paid in full)', 'LKR\u00A00.00']);
    assert.deepEqual(last(invoiceView({ snapshot: paid(10_000_000) })), ['In credit', 'LKR\u00A01,000.00']);
  });

  test('VOID is a word on the paper and on each page, with the Colombo date', () => {
    const view = invoiceView({ snapshot: stored(), isVoid: true, voidedAt: '2026-12-14T20:00:00.000Z', replacedByNumber: 'INV-0008' });
    assert.deepEqual(view.notices, ['VOID since 15 Dec 2026. INV-0008 replaces it.']);
    assert.match(invoiceHtml(view), /<span>VOID<\/span>/);
    assert.doesNotMatch(invoiceHtml(invoiceView({ snapshot: stored() })), />VOID/);
  });

  test('without a logo the name stands alone, and an invalid address is never used', () => {
    assert.match(invoiceHtml(invoiceView({ snapshot: stored() })), new RegExp(`<img class="logo" src="app://ui/logo/${'ab'.repeat(32)}"`));
    for (const logoHash of [null, undefined, '', '../x', 'https://example.com/a.png']) {
      const page = invoiceHtml(invoiceView({ snapshot: stored({ business: { ...stored().business, logoHash } }) }));
      assert.doesNotMatch(page, /<img/);
      assert.match(page, /business-name">Test Catering</);
    }
  });

  test('figures that do not agree are noticed', () => {
    assert.equal(addsUp(stored()), true);
    assert.equal(addsUp(stored({ kind: 'supplementary', bookingChargesCents: 12_000_000, balanceCents: 8_000_000 })), true);
    const wrongLine = stored();
    wrongLine.lines[1] = { ...wrongLine.lines[1], quantity: 1_201 };
    for (const broken of [
      wrongLine, stored({ totalCents: 9_900_001 }), stored({ receivedCents: 4_000_001, balanceCents: 5_899_999 }), stored({ balanceCents: 5_900_001 }),
      stored({ bookingChargesCents: 12_000_000, balanceCents: 8_000_000 }),
    ]) assert.equal(addsUp(broken), false);
  });
});
