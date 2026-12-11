/**
 * Turns the saved "before" and "after" of an activity entry into words. The log keeps whatever each service wrote, so a
 * field without a name here is still shown, under its own name in plain words.
 */
import { STATUS_LABELS } from '/shared/constants.js';
import { count, formatDate, money } from '../../lib/format.js';

const LABELS = {
  nameEn: 'English name', nameSi: 'Sinhala name', totalCents: 'Total', amountCents: 'Amount', entryDate: 'Date', chargeCents: 'Cancellation charge', stage: 'Food',
  preparation: 'Food', onHandQty: 'In the store', damagedQty: 'Damaged', ownedQty: 'Total owned', costCents: 'Cost', rentalPriceCents: 'Rental price',
  replacementPriceCents: 'Replacement price', sellingPriceCents: 'Selling price', lowStockThreshold: 'Low stock below', openingQuantity: 'First quantity',
  lastValue: 'Last number used', agreedPriceCents: 'Agreed price', changedFields: 'Changed', loss: 'Incident', lines: 'Items', value: 'Items', servings: 'Plates',
};
/** Numbers that only the program uses. */
const isInternal = (key) => /(^id|Id|[Hh]ash|^version)$/.test(key);
const plainWords = (key) => key.replace(/(Cents|Qty)$/, '').replace(/([A-Z])/g, ' $1').toLowerCase();
const labelOf = (key) => { const text = LABELS[key] ?? plainWords(key); return text[0].toUpperCase() + text.slice(1); };

function say(key, value) {
  if (value === null || value === undefined || value === '') return 'Not set';
  if (Array.isArray(value)) return value.length === 0 ? 'None' : value.map((entry) => sayEntry(key, entry)).join('\n');
  if (typeof value === 'object') return sayEntry(key, value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (key.endsWith('Cents')) return money(value);
  if (typeof value === 'number') return count(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  if (key === 'status') return STATUS_LABELS.booking[value]?.text ?? value;
  if (key === 'stage' || key === 'preparation') return plainWords(value.replaceAll('_', ' '));
  return value;
}

/** One line of a list: a change in words, a field name, or "ITM-004: quantity 90". */
function sayEntry(key, entry) {
  if (key === 'changedFields') return labelOf(entry);
  if (typeof entry !== 'object' || entry === null) return say('', entry);
  if (entry.text) return entry.text;
  const { code, ...rest } = entry;
  const parts = Object.entries(rest).filter(([name]) => !isInternal(name)).map(([name, value]) => `${labelOf(name).toLowerCase()} ${say(name, value)}`);
  return `${code ? `${code}: ` : ''}${parts.join(', ')}`;
}

/** Only what differs. A list in place of an object (accepted shortages) is one field. */
export function changesOf({ before, after }) {
  const asFields = (saved) => (Array.isArray(saved) ? { value: saved } : saved ?? {});
  const [old, now] = [asFields(before), asFields(after)];
  return [...new Set([...Object.keys(old), ...Object.keys(now)])]
    .filter((key) => !isInternal(key) && JSON.stringify(old[key]) !== JSON.stringify(now[key]))
    .map((key) => ({ label: labelOf(key), before: key in old ? say(key, old[key]) : '', after: key in now ? say(key, now[key]) : '' }));
}
