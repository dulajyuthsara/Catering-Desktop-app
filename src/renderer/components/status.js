/** Status labels: text plus colour plus an icon for danger and warning, so greyscale prints still differ. */
import { STATUS_LABELS } from '/shared/constants.js';
import { h, icon } from '../lib/dom.js';

const TONE_ICONS = { danger: 'circle-alert', warning: 'clock' };

/** statusLabel('rental', 'overdue') or statusLabel('booking', 'confirmed', { text: 'Overdue 3 days' }) */
export function statusLabel(dimension, key, { text } = {}) {
  const entry = STATUS_LABELS[dimension]?.[key];
  if (!entry) throw new Error(`Unknown status ${dimension}.${key}`);
  return statusPill(text ?? entry.text, entry.tone);
}

/** For the few labels that are not in the shared vocabulary: Active, Archived, Low stock. */
export function statusPill(text, tone = 'neutral') {
  const iconName = TONE_ICONS[tone];
  return h('span', { class: ['status', `status--${tone}`], 'aria-label': text },
    iconName ? icon(iconName, { size: 12 }) : null, h('span', null, text));
}

/** Item status: Active / Archived, plus Low stock (PC-05). */
export const itemStatusLabels = (item) => [
  statusPill(item.archivedAt ? 'Archived' : 'Active', item.archivedAt ? 'neutral' : 'success'),
  item.isLowStock ? statusPill('Low stock', 'warning') : null,
];
