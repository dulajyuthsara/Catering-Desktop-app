import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { estimate, priceBooking, priceMenu } from '../../src/main/domain/pricing.js';
import { MAX_CENTS } from '../../src/shared/money.js';

const line = (unitPriceCents, unitCostCents, portions = 1) => ({ unitPriceCents, unitCostCents, portions });

// The synthetic example of the costing skill: rice, chicken, dhal and salad.
const PLATE = [line(12_000, 5_500), line(28_000, 16_500), line(8_000, 3_000), line(7_000, 2_850)];

describe('priceMenu (Q7, Q31)', () => {
  test('worked example: 120 plates at 550.00', () => {
    assert.deepEqual(priceMenu({ servings: 120, items: PLATE }), {
      calculatedPriceCents: 55_000,
      platePriceCents: 55_000,
      plateCostCents: 27_850,
      plateProfitCents: 27_150,
      revenueCents: 6_600_000,
      costCents: 3_342_000,
      profitCents: 3_258_000,
      marginPercent: 49.36,
      markupPercent: 97.49,
      missingCosts: 0,
      costsComplete: true,
    });
  });

  test('portions multiply both price and cost', () => {
    const priced = priceMenu({ servings: 3, items: [line(12_000, 5_501, 2), line(8_000, 3_000)] });
    assert.equal(priced.platePriceCents, 32_000);
    assert.equal(priced.plateCostCents, 14_002);
    assert.equal(priced.revenueCents, 96_000);
    assert.equal(priced.costCents, 42_006);
  });

  test('PC-07: the agreed price replaces the sum, and the sum is kept beside it', () => {
    const priced = priceMenu({ servings: 100, agreedPriceCents: 50_000, items: PLATE });
    assert.equal(priced.calculatedPriceCents, 55_000);
    assert.equal(priced.platePriceCents, 50_000);
    assert.equal(priced.revenueCents, 5_000_000);
    assert.equal(priced.profitCents, 2_215_000);
    assert.equal(priced.marginPercent, 44.3);
    assert.equal(priceMenu({ servings: 100, agreedPriceCents: 0, items: PLATE }).revenueCents, 0, 'an agreed price of zero counts');
  });

  test('PC-08: a missing cost is not a cost of zero', () => {
    const missing = priceMenu({ servings: 10, items: [line(12_000, 5_500), line(28_000, null), line(8_000, undefined)] });
    assert.equal(missing.missingCosts, 2);
    assert.equal(missing.costsComplete, false);
    assert.equal(missing.revenueCents, 480_000, 'the price is still complete');
    for (const figure of ['profitCents', 'plateProfitCents', 'marginPercent', 'markupPercent']) assert.equal(missing[figure], null, figure);

    const free = priceMenu({ servings: 10, items: [line(12_000, 0)] });
    assert.equal(free.missingCosts, 0);
    assert.equal(free.profitCents, 120_000);
    assert.equal(free.marginPercent, 100);
    assert.equal(free.markupPercent, null, 'a markup on nothing is undefined');
  });

  test('a loss is shown as a loss', () => {
    const priced = priceMenu({ servings: 10, agreedPriceCents: 20_000, items: PLATE });
    assert.equal(priced.plateProfitCents, -7_850);
    assert.equal(priced.profitCents, -78_500);
    assert.equal(priced.marginPercent, -39.25);
  });

  test('F-01: large totals stay exact, and what cannot be exact is refused', () => {
    assert.equal(priceMenu({ servings: 9_999, items: [line(123_457, 1)] }).revenueCents, 1_234_446_543);
    assert.equal(priceMenu({ servings: 1_000_000, items: [line(1_000_000, 1)] }).revenueCents, MAX_CENTS);
    assert.throws(() => priceMenu({ servings: 1_000_000, items: [line(1_000_001, 1)] }), RangeError);
    assert.throws(() => priceMenu({ servings: 1, items: [line(12_000, 5_500, 0.5)] }), RangeError);
    assert.throws(() => priceMenu({ servings: 1, items: [line(120.5, 1)] }), RangeError);
  });
});

describe('estimate', () => {
  test('margin is a share of the price, markup a share of the cost', () => {
    assert.deepEqual(estimate(50_000, 33_000), { costsComplete: true, profitCents: 17_000, marginPercent: 34, markupPercent: 51.52 });
  });

  test('nothing is divided by zero', () => {
    assert.deepEqual(estimate(0, 0), { costsComplete: true, profitCents: 0, marginPercent: null, markupPercent: null });
    assert.deepEqual(estimate(0, 3_000), { costsComplete: true, profitCents: -3_000, marginPercent: null, markupPercent: -100 });
  });

  test('PC-08: an incomplete cost gives no figures', () => {
    assert.deepEqual(estimate(50_000, 33_000, false), {
      costsComplete: false, profitCents: null, marginPercent: null, markupPercent: null,
    });
  });
});

describe('priceBooking', () => {
  const empty = { menus: [], rentals: [], extras: [], transportChargeCents: 0, discountCents: 0 };
  const adults = { servings: 150, agreedPriceCents: null, items: PLATE };
  const children = { servings: 40, agreedPriceCents: 18_000, items: [line(12_000, 5_500), line(8_000, 3_000)] };
  const rentals = [{ quantity: 200, unitPriceCents: 2_500 }, { quantity: 10, unitPriceCents: 15_000 }];

  test('catering only', () => {
    const priced = priceBooking({ ...empty, menus: [adults, children] });
    assert.deepEqual(priced.menus.map((menu) => menu.revenueCents), [8_250_000, 720_000]);
    assert.equal(priced.cateringTotalCents, 8_970_000);
    assert.equal(priced.rentalTotalCents, 0);
    assert.equal(priced.contractTotalCents, 8_970_000);
    assert.deepEqual(priced.cateringEstimate, {
      costCents: 4_517_500, missingCosts: 0, costsComplete: true,
      profitCents: 4_452_500, marginPercent: 49.64, markupPercent: 98.56,
    });
  });

  test('rental only has no catering estimate to divide', () => {
    const priced = priceBooking({ ...empty, rentals });
    assert.deepEqual(priced.rentalLineCents, [500_000, 150_000]);
    assert.equal(priced.contractTotalCents, 650_000);
    assert.equal(priced.cateringTotalCents, 0);
    assert.equal(priced.cateringEstimate.profitCents, 0);
    assert.equal(priced.cateringEstimate.marginPercent, null);
  });

  test('food, equipment, transport, extra charges and a discount', () => {
    const priced = priceBooking({
      menus: [adults, children], rentals, extras: [{ amountCents: 100_000 }, { amountCents: 25_050 }],
      transportChargeCents: 350_000, discountCents: 95_050,
    });
    assert.equal(priced.extrasTotalCents, 125_050);
    assert.equal(priced.transportChargeCents, 350_000);
    assert.equal(priced.subtotalCents, 10_095_050);
    assert.equal(priced.discountCents, 95_050);
    assert.equal(priced.contractTotalCents, 10_000_000);
    assert.equal(priced.cateringEstimate.profitCents, 4_452_500, 'the estimate covers food only');
  });

  test('PC-08: one missing cost makes the whole estimate incomplete, not the price', () => {
    const priced = priceBooking({ ...empty, menus: [adults, { ...children, items: [line(12_000, null)] }] });
    assert.equal(priced.contractTotalCents, 8_970_000);
    assert.equal(priced.cateringEstimate.missingCosts, 1);
    assert.equal(priced.cateringEstimate.profitCents, null);
    assert.equal(priced.cateringEstimate.marginPercent, null);
  });

  test('large values stay exact, and too large a total is refused', () => {
    const half = { quantity: 500_000, unitPriceCents: 1_000_000 };
    assert.equal(priceBooking({ ...empty, rentals: [half, half] }).contractTotalCents, MAX_CENTS);
    assert.throws(() => priceBooking({ ...empty, rentals: [half, half], transportChargeCents: 1 }), RangeError);
  });

  test('F-02: the number of days never changes the price', () => {
    const booking = (days) => ({ ...empty, days, rentals: rentals.map((rental) => ({ ...rental, days })) });
    const oneDay = priceBooking(booking(1));
    assert.deepEqual(priceBooking(booking(6)), oneDay);
    assert.equal(oneDay.contractTotalCents, 650_000);
    assert.doesNotMatch(JSON.stringify(oneDay), /day/i);
  });
});
