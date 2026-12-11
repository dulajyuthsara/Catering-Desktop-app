import { css, html } from './html.js';

/** The program's own address. The document policy allows fonts and pictures from here only. */
const ORIGIN = 'app://ui/';

/** A stored logo by the hash in the snapshot, so an old bill keeps its old logo (F-04). */
export const logoAddress = (hash) => (/^[0-9a-f]{64}$/.test(hash ?? '') ? `${ORIGIN}logo/${hash}` : null);

/** The same files and ranges as the interface. Sinhala comes last, so each script gets its own font. */
const FONTS = css`
@font-face { font-family: "Inter"; font-weight: 100 900; src: url("app://ui/assets/fonts/inter-latin-wght-normal.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
@font-face { font-family: "Inter"; font-weight: 100 900; src: url("app://ui/assets/fonts/inter-latin-ext-wght-normal.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: "Source Serif 4"; font-weight: 600; src: url("app://ui/assets/fonts/source-serif-4-latin-600-normal.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
@font-face { font-family: "Source Serif 4"; font-weight: 600; src: url("app://ui/assets/fonts/source-serif-4-latin-ext-600-normal.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: "Noto Sans Sinhala"; font-weight: 400; src: url("app://ui/assets/fonts/noto-sans-sinhala-sinhala-400-normal.woff2") format("woff2");
  unicode-range: U+0964-0965, U+0D81-0DF4, U+1CF2, U+200C-200D, U+25CC, U+111E1-111F4; }
@font-face { font-family: "Noto Sans Sinhala"; font-weight: 600; src: url("app://ui/assets/fonts/noto-sans-sinhala-sinhala-600-normal.woff2") format("woff2");
  unicode-range: U+0964-0965, U+0D81-0DF4, U+1CF2, U+200C-200D, U+25CC, U+111E1-111F4; }`;

/**
 * The frame of every document. Page numbers are CSS margin boxes, because Chromium draws those
 * in the same way for the Windows print window and for a PDF. The header and footer options of
 * `printToPDF` do not exist for printing. A screen shows no margin boxes, so the preview repeats
 * their text at the end of the sheet.
 */
const BASE = css`
*, *::before, *::after { box-sizing: border-box; }
:root { --ink: #000; --soft: #3B4656; --line: #C3CBD5; --strong: #55606F; --brand: #064E3B;
  --ui: "Inter", "Noto Sans Sinhala", "Segoe UI", sans-serif; --display: "Source Serif 4", "Noto Sans Sinhala", Georgia, serif; }
/* Said here as well: otherwise the grey of the window itself is printed. */
html { background: #FFF; color: var(--ink); font: 10pt/1.45 var(--ui); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; overflow-wrap: anywhere; }
h1, h2, p, table, dl, dd, ul { margin: 0; padding: 0; }
[lang="si"] { line-height: 1.7; }
.second { display: block; font-size: 0.9em; color: var(--soft); }
.lines { white-space: pre-line; }
.number { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
/* Not collapsed: a repeated heading would lose its rule on the second page. */
table { width: 100%; border-collapse: separate; border-spacing: 0; }
th, td { text-align: left; vertical-align: top; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
@media print { .screen { display: none; } }
@media screen {
  html { background: #F8FAFC; }
  body { position: relative; display: flex; flex-direction: column; width: 210mm; min-height: 297mm; margin: 20px auto;
    padding: 15mm 15mm 10mm; background: #FFF; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.14); zoom: min(1, calc(100vw / 850px)); }
  .screen { display: flex; justify-content: space-between; gap: 8mm; margin-top: auto; padding-top: 8mm; font-size: 8pt; color: var(--soft); }
}`;

const PORTRAIT = css`@page { size: A4 portrait; }`;
const LANDSCAPE = css`@page { size: A4 landscape; }
@media screen { body { width: 297mm; min-height: 210mm; zoom: min(1, calc(100vw / 1180px)); } }`;

const footer = ({ reference, note }) => css`
@page { margin: 15mm 15mm 19mm; background: #FFF; color: #3B4656; font: 8pt/1.4 "Inter", "Noto Sans Sinhala", sans-serif;
  @bottom-left { content: ${reference}; padding-top: 4mm; vertical-align: top; white-space: nowrap; }
  @bottom-center { content: ${note}; padding-top: 4mm; vertical-align: top; white-space: nowrap; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); padding-top: 4mm; vertical-align: top; white-space: nowrap; } }`;

/**
 * @param {{title: string, reference: string, note?: string, landscape?: boolean, styles: object, body: object}} document
 *   `title` names the print job. `reference` and `note` are at the foot of every page.
 * @returns {string} the complete document
 */
export function page({ title, reference, note = '', landscape = false, styles, body }) {
  return html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>${FONTS}${BASE}${landscape ? LANDSCAPE : PORTRAIT}${footer({ reference, note })}${styles}</head>
<body>${body}<footer class="screen"><span>${reference}</span><span>${note}</span></footer></body></html>`.toString();
}
