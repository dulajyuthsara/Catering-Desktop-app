import { centsOfShare, multiplyCents, percentOf, sumCents } from '../../shared/money.js';

/**
 * The one place that turns lines into totals. Pure, integer cents throughout.
 * Days never appear here: rent is a fixed price per event (Q4, Q5, F-02).
 */

/**
 * A plate and its estimate (Q7, Q31).
 *
 * An item without a cost makes the estimate incomplete. It is never treated as free,
 * so profit, margin and markup stay null until every cost is known (PC-08).
 *
 * @param {{servings: number, agreedPriceCents?: number|null,
 *          items: {portions: number, unitPriceCents: number, unitCostCents: number|null}[]}} menu
 */
export function priceMenu({ servings, agreedPriceCents = null, items }) {
  const calculatedPriceCents = sumCents(items.map((item) => multiplyCents(item.unitPriceCents, item.portions)));
  const platePriceCents = agreedPriceCents ?? calculatedPriceCents; // PC-07
  const missingCosts = items.filter((item) => item.unitCostCents === null || item.unitCostCents === undefined).length;
  const plateCostCents = sumCents(items.map((item) => multiplyCents(item.unitCostCents ?? 0, item.portions)));
  const revenueCents = multiplyCents(platePriceCents, servings);
  const costCents = multiplyCents(plateCostCents, servings);
  return {
    calculatedPriceCents,
    platePriceCents,
    plateCostCents,
    revenueCents,
    costCents,
    missingCosts,
    ...estimate(revenueCents, costCents, missingCosts === 0),
    plateProfitCents: missingCosts === 0 ? platePriceCents - plateCostCents : null,
  };
}

/** Estimated profit. Margin is a share of the price, markup a share of the cost. */
export function estimate(revenueCents, costCents, costsComplete = true) {
  if (!costsComplete) return { costsComplete: false, profitCents: null, marginPercent: null, markupPercent: null };
  const profitCents = revenueCents - costCents;
  return {
    costsComplete: true,
    profitCents,
    marginPercent: percentOf(profitCents, revenueCents),
    markupPercent: percentOf(profitCents, costCents),
  };
}

/**
 * The agreed price of a booking.
 *
 * ADR 0011: an item line charges only the units booked singly (`quantity - setQty`). A set has
 * its own price, so its units are charged once, on the set line.
 *
 * @param {{menus: object[], rentals: {quantity: number, setQty?: number, unitPriceCents: number}[],
 *          sets?: {quantity: number, unitPriceCents: number}[],
 *          extras: {amountCents: number}[], transportChargeCents: number, discountCents: number,
 *          discountBp?: number|null}} booking  a percentage discount (PC-27) replaces `discountCents`
 */
export function priceBooking({ menus, rentals, sets = [], extras, transportChargeCents, discountCents: typedCents, discountBp = null }) {
  const pricedMenus = menus.map(priceMenu);
  const rentalLineCents = rentals.map((line) => multiplyCents(line.unitPriceCents, line.quantity - (line.setQty ?? 0)));
  const setLineCents = sets.map((set) => multiplyCents(set.unitPriceCents, set.quantity));
  const cateringTotalCents = sumCents(pricedMenus.map((menu) => menu.revenueCents));
  const rentalTotalCents = sumCents([...rentalLineCents, ...setLineCents]);
  const extrasTotalCents = sumCents(extras.map((extra) => extra.amountCents));
  const subtotalCents = sumCents([cateringTotalCents, rentalTotalCents, transportChargeCents, extrasTotalCents]);
  const discountCents = discountBp ? centsOfShare(subtotalCents, discountBp) : typedCents;
  const missingCosts = pricedMenus.reduce((count, menu) => count + menu.missingCosts, 0);
  const cateringCostCents = sumCents(pricedMenus.map((menu) => menu.costCents));
  return {
    menus: pricedMenus,
    rentalLineCents,
    setLineCents,
    cateringTotalCents,
    rentalTotalCents,
    extrasTotalCents,
    transportChargeCents,
    subtotalCents,
    discountCents,
    discountBp,
    contractTotalCents: subtotalCents - discountCents,
    // F-10: an estimate for staff. Never an expense and never on a customer document.
    cateringEstimate: {
      costCents: cateringCostCents,
      missingCosts,
      ...estimate(cateringTotalCents, cateringCostCents, missingCosts === 0),
    },
  };
}
