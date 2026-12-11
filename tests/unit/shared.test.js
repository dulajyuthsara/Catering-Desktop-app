import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import * as dates from '../../src/shared/dates.js';
import { centsOfShare, formatAmount, formatMoney, formatShare, multiplyCents, parseMoney, percentOf, sumCents } from '../../src/shared/money.js';
import { cleanLine, cleanText, likePattern, phoneKey, searchKey } from '../../src/shared/text.js';

describe('money (F-01)', () => {
  test('parses what staff type, without floats', () => {
    for (const [text, cents] of [
      ['12500', 1_250_000], ['12,500', 1_250_000], ['12500.50', 1_250_050], ['12,500.5', 1_250_050],
      ['Rs. 1,250.50', 125_050], ['LKR 0.01', 1], ['0', 0], [' 7.05 ', 705],
      // These are the values that go wrong when parsed as floating point numbers.
      ['1.15', 115], ['4.35', 435], ['1.005', null], ['8.29', 829], ['1234567.89', 123_456_789],
    ]) assert.equal(parseMoney(text), cents, text);
  });

  test('refuses anything that is not a clear amount', () => {
    for (const text of ['', 'abc', '-5', '1,25', '12,50,0', '1.2.3', '1e5', '.', '5.', '٣', '99999999999999']) {
      assert.equal(parseMoney(text), null, text);
    }
  });

  test('formats cents', () => {
    assert.equal(formatAmount(0), '0.00');
    assert.equal(formatAmount(5), '0.05');
    assert.equal(formatAmount(123_456_789), '1,234,567.89');
    assert.equal(formatMoney(1_250_000), 'LKR 12,500.00');
    assert.equal(formatMoney(-90_000), '-LKR 900.00');
    assert.throws(() => formatAmount(1.5), TypeError);
  });

  test('parsing a formatted amount gives the same cents', () => {
    for (let cents = 0; cents < 300_000; cents += 37) assert.equal(parseMoney(formatAmount(cents)), cents);
  });

  test('refuses inexact arithmetic', () => {
    assert.equal(multiplyCents(2_500, 150), 375_000);
    assert.throws(() => multiplyCents(2_500, 1.5), RangeError);
    assert.throws(() => multiplyCents(1_000_000_000, 1_000_000), RangeError);
    assert.throws(() => sumCents([0.1, 0.2]), RangeError);
  });

  test('a percentage of nothing is undefined, not zero', () => {
    assert.equal(percentOf(34, 100), 34);
    assert.equal(percentOf(1, 3), 33.33);
    assert.equal(percentOf(5, 0), null);
  });

  test('PC-27: a percentage discount is exact cents, half up, and safe for the largest amount', () => {
    assert.equal(centsOfShare(12_340, 1_250), 1_543);
    assert.equal(centsOfShare(10_000, 1_000), 1_000);
    assert.equal(centsOfShare(3, 5_000), 2, 'half a cent rounds up');
    assert.equal(centsOfShare(1, 4_999), 0);
    assert.equal(centsOfShare(0, 10_000), 0);
    assert.equal(centsOfShare(1_000_000_000_000, 10_000), 1_000_000_000_000);
    assert.equal(centsOfShare(999_999_999_999, 3_333), 333_300_000_000);
    assert.deepEqual([formatShare(1_000), formatShare(1_250), formatShare(725), formatShare(1)], ['10%', '12.5%', '7.25%', '0.01%']);
  });
});

describe('business dates (S-11)', () => {
  test('AV-18: just after midnight in Colombo is the new day, although UTC is still on the old one', () => {
    assert.equal(dates.toBusinessDate(new Date('2026-12-07T18:45:00Z')), '2026-12-08');
    assert.equal(dates.toBusinessTime(new Date('2026-12-07T18:45:00Z')), '00:15');
    assert.equal(dates.toBusinessDate(new Date('2026-12-07T18:29:59Z')), '2026-12-07');
  });

  test('AV-17: counts across month ends, year ends and leap days', () => {
    assert.equal(dates.addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(dates.addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(dates.addDays('2027-02-28', 1), '2027-03-01');
    assert.equal(dates.inclusiveDays('2026-12-30', '2027-01-02'), 4);
    assert.equal(dates.inclusiveDays('2028-02-28', '2028-03-01'), 3);
    assert.equal(dates.inclusiveDays('2026-12-08', '2026-12-08'), 1);
  });

  test('accepts only real calendar dates', () => {
    assert.ok(dates.isBusinessDate('2028-02-29'));
    for (const value of ['2027-02-29', '2026-13-01', '2026-00-10', '2026-1-5', '08/12/2026', '', null, 20261208]) {
      assert.equal(dates.isBusinessDate(value), false, String(value));
    }
  });

  test('handles months', () => {
    assert.equal(dates.monthEnd('2028-02'), '2028-02-29');
    assert.equal(dates.addMonths('2026-11', 3), '2027-02');
    assert.equal(dates.addMonths('2026-01', -1), '2025-12');
  });

  test('formats for people', () => {
    assert.equal(dates.formatDate('2026-12-08'), '8 Dec 2026');
    assert.equal(dates.formatDateWithDay('2026-12-08'), 'Tue 8 Dec 2026');
    assert.equal(dates.formatDateRange('2026-12-08', '2026-12-10'), '8 – 10 Dec 2026');
    assert.equal(dates.formatDateRange('2026-12-30', '2027-01-02'), '30 Dec 2026 – 2 Jan 2027');
    assert.equal(dates.formatDateRange('2026-11-30', '2026-12-02'), '30 Nov – 2 Dec 2026');
    assert.equal(dates.formatTime('00:05'), '12:05 AM');
    assert.equal(dates.formatTime('16:30'), '4:30 PM');
    assert.equal(dates.formatTimestamp('2026-12-08T11:00:00.000Z'), '8 Dec 2026, 4:30 PM');
  });
});

describe('text (Q17)', () => {
  const SRI = 'ශ්\u200Dරී';
  const COMPOSED = 'කෝප්ප';
  const DECOMPOSED = 'කෝප්ප';

  test('keeps the joiner that Sinhala spelling needs', () => {
    assert.equal(cleanLine(`  ${SRI}  `), SRI);
    assert.ok(cleanLine(SRI).includes('\u200D'));
  });

  test('stores composed and decomposed spellings identically', () => {
    assert.equal(cleanLine(DECOMPOSED), COMPOSED);
  });

  test('finds a name with or without its joiner, in either composition', () => {
    assert.equal(searchKey(SRI), searchKey(SRI.replace('\u200D', '')));
    assert.equal(searchKey(COMPOSED), searchKey(DECOMPOSED));
    assert.equal(searchKey('Chicken  CURRY'), 'chicken curry');
  });

  test('removes control and direction-override characters', () => {
    assert.equal(cleanLine('a\u0000b\u202Ec\uFEFF'), 'abc');
    assert.equal(cleanLine('one\r\ntwo'), 'one two');
    assert.equal(cleanText('one\r\ntwo\u0007'), 'one\ntwo');
  });

  test('escapes search wildcards', () => {
    assert.equal(likePattern('50%_\\'), '%50\\%\\_\\\\%');
  });

  test('compares phone numbers by their digits', () => {
    for (const phone of ['077 123 4567', '+94 77 123 4567', '0094771234567', '077-1234567']) {
      assert.equal(phoneKey(phone), '0771234567', phone);
    }
  });
});
