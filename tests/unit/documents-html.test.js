import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { css, html, names, words } from '../../src/main/documents/html.js';

const HOSTILE = '"><script>alert(1)</script>\'&';

describe('document markup', () => {
  test('every value is escaped, between tags and inside attributes', () => {
    const safe = '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&#39;&amp;';
    assert.equal(html`<p title="${HOSTILE}">${HOSTILE}</p>`.toString(), `<p title="${safe}">${safe}</p>`);
    assert.equal(html`<ul>${[HOSTILE, html`<li>${1}</li>`]}</ul>`.toString(), `<ul>${safe}<li>1</li></ul>`);
    assert.equal(html`${null}${undefined}${false}${0}${''}`.toString(), '0');
  });

  test('a stored text can never be passed as markup', () => {
    const frozen = Object.freeze([HOSTILE]);
    for (const tag of [html, css]) {
      for (const value of [HOSTILE, [HOSTILE], frozen, Object.assign([HOSTILE], { raw: [HOSTILE] })]) assert.throws(() => tag(value), TypeError);
    }
    for (const value of [{ toString: () => HOSTILE }, new String(HOSTILE), true, () => HOSTILE]) assert.throws(() => html`<p>${value}</p>`, TypeError);
    assert.throws(() => html`<p class=${'a'}></p>`, /quotes/);
    const forged = Object.create(Object.getPrototypeOf(html`<b></b>`));
    assert.throws(() => html`${forged}`, TypeError);
  });

  test('a value in a style sheet is a quoted text and cannot leave it', () => {
    const sheet = css`a { content: ${'INV-1 "</style>\\'}; }`.toString();
    assert.equal(sheet, '<style>a { content: "INV\\2d 1 \\22 \\3c \\2f style\\3e \\5c "; }</style>');
  });

  test('Sinhala is marked, keeps its joiner, and one language stands alone (Q17)', () => {
    const si = '\u0DC1\u0DCA\u200D\u0DBB\u0DD3';
    assert.equal(words(si).toString(), `<span lang="si">${si}</span>`);
    assert.equal(words('Plates').toString(), 'Plates');
    assert.equal(names({ en: 'Plates', si }).toString(), `Plates<span class="second" lang="si">${si}</span>`);
    assert.equal(names({ en: '', si }).toString(), `<span lang="si">${si}</span>`);
    assert.equal(names({ en: 'Plates', si: '' }).toString(), 'Plates');
  });
});
