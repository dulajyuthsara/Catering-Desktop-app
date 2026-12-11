import { css } from './html.js';

/** Dispatch notes and reports are for staff (docs/UI_UX_DESIGN.md, section 11). */
export const INTERNAL_NOTE = 'Internal - not for the customer';

export const INTERNAL_STYLES = css`
.top { display: flex; justify-content: space-between; align-items: flex-end; gap: 10mm; padding-bottom: 3mm; border-bottom: 1pt solid var(--ink); }
.top > :last-child { text-align: right; }
h1 { font: 600 17pt/1.25 var(--display); }
h2 { margin-bottom: 1mm; font-size: 9pt; font-weight: 600; color: var(--soft); }
.soft { color: var(--soft); }
.strong { font-weight: 600; }
.facts { display: flex; flex-wrap: wrap; gap: 1mm 8mm; margin: 3mm 0 5mm; }
.facts div { display: flex; gap: 2mm; }
.facts dt { color: var(--soft); }
.grid th { padding: 0 0 1.5mm 3mm; border-bottom: 1pt solid var(--ink); font-size: 0.9em; font-weight: 600; vertical-align: bottom; overflow-wrap: normal; }
.grid td { padding: 1.3mm 0 1.3mm 3mm; border-bottom: 0.5pt solid var(--line); }
.grid th:first-child, .grid td:first-child { padding-left: 0; }
.grid th.number { white-space: normal; }`;
