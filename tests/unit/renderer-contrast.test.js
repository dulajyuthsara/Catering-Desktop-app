import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

/** Recalculates the contrast table of docs/UI_UX_DESIGN.md section 3 from the real tokens.css. */
const css = readFileSync(new URL('../../src/renderer/styles/tokens.css', import.meta.url), 'utf8');
const token = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map(([, name, value]) => [name, value]));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const of = (name) => (name === 'white' ? '#FFFFFF' : token[name]);

/** [foreground, background, minimum ratio]. Text 4.5, controls, focus and graphics 3. */
const PAIRS = [
  ['text', 'surface', 4.5], ['text', 'canvas', 4.5], ['text', 'surface-hover', 4.5], ['text', 'accent-tint', 4.5],
  ['text-muted', 'surface', 4.5], ['text-muted', 'canvas', 4.5], ['text-muted', 'surface-hover', 4.5], ['text-muted', 'accent-tint', 4.5],
  ['text-placeholder', 'surface', 4.5], ['accent-text', 'surface', 4.5], ['accent-text', 'accent-tint', 4.5],
  ['white', 'accent', 4.5], ['white', 'accent-hover', 4.5], ['white', 'accent-active', 4.5], ['white', 'danger', 4.5], ['white', 'danger-hover', 4.5],
  ['danger-text', 'surface', 4.5], ['danger-text', 'canvas', 4.5],
  ['success-text', 'success-bg', 4.5], ['warning-text', 'warning-bg', 4.5], ['danger-status-text', 'danger-status-bg', 4.5],
  ['info-text', 'info-bg', 4.5], ['neutral-text', 'neutral-bg', 4.5], ['cancelled-text', 'cancelled-bg', 4.5],
  ['neutral-text', 'surface', 4.5], ['info-text', 'info-bg', 4.5],
  ['sidebar-text', 'sidebar-bg', 4.5], ['sidebar-muted', 'sidebar-bg', 4.5], ['sidebar-text', 'sidebar-hover', 4.5], ['sidebar-active-text', 'sidebar-active', 4.5],
  ['white', 'text', 4.5], ['white', 'chart-paid', 4.5], ['white', 'chart-unpaid', 4.5], ['white', 'chart-credit', 4.5], ['white', 'chart-part', 4.5],
  ['control', 'surface', 3], ['control', 'canvas', 3], ['focus', 'surface', 3], ['focus', 'canvas', 3], ['focus-on-dark', 'sidebar-bg', 3],
  ['gold', 'sidebar-bg', 3], ['gold', 'sidebar-active', 3], ['chart-expense', 'surface', 3],
  ['success-text', 'surface', 4.5], ['warning-text', 'surface', 4.5], ['accent-text', 'canvas', 4.5],
];

test('every text, control and focus pair in the design tokens meets WCAG contrast', () => {
  const failures = [];
  for (const [foreground, background, minimum] of PAIRS) {
    assert.ok(of(foreground) && of(background), `unknown token in ${foreground} on ${background}`);
    const value = ratio(of(foreground), of(background));
    if (value < minimum) failures.push(`${foreground} on ${background}: ${value.toFixed(2)} (needs ${minimum})`);
  }
  assert.deepEqual(failures, []);
});

test('colours that must never carry text really are below the text limit', () => {
  // Documented restrictions: gold, emerald and warning are graphics only.
  assert.ok(ratio(of('gold'), '#FFFFFF') < 3);
  assert.ok(ratio(of('emerald'), '#FFFFFF') < 4.5);
  assert.ok(ratio(of('warning'), '#FFFFFF') < 4.5);
});
