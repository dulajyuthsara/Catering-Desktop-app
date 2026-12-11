import { formatDate, formatMonth, formatTimestamp } from '../../shared/dates.js';
import { formatAmount } from '../../shared/money.js';
import { css, html, names, words } from './html.js';
import { INTERNAL_NOTE, INTERNAL_STYLES } from './internal.js';
import { page } from './page.js';

/** The same limit as the Excel sheet. */
const PORTRAIT_COLUMNS = 6;

/** References, states and phone numbers are unreadable when a narrow column breaks them. */
const SHORT = /^(.{0,12}|[\d +()-]{1,20})$/;
const textStyle = (text) => (SHORT.test(text) ? 'short' : 'text');

/** The same column types as excel.js. A missing value stays empty and is never shown as zero. */
const TYPES = {
  text: { write: String },
  name: { write: (value) => value },
  date: { write: formatDate, short: true },
  month: { write: formatMonth, short: true },
  number: { write: (value) => value.toLocaleString('en-US'), right: true },
  money: { write: formatAmount, right: true },
  percent: { write: (value) => `${value.toFixed(2)}%`, right: true },
};

/** The rows and totals of `reports.run`, as text. Nothing is added up here, so paper and screen agree. */
export function reportView(report) {
  const columns = report.columns.map(({ key, label, type }) => ({
    key, type, label: type === 'money' ? `${label} (${report.currencySymbol})` : label,
    style: (TYPES[type].right && 'number') || (TYPES[type].short && 'short') || 'text',
  }));
  const cell = (column, value) => {
    const text = value === null || value === undefined ? '' : TYPES[column.type].write(value);
    return { style: column.style === 'text' ? textStyle(text) : column.style, value: text };
  };
  const totalRow = (label, totals) => {
    const cells = columns.map((column) => cell(column, totals[column.key]));
    if (cells[0].value === '') cells[0] = { style: textStyle(label), value: label };
    return { cells, isTotal: true };
  };
  return {
    title: report.title,
    businessName: report.businessName,
    isEstimate: report.isEstimate,
    facts: [...report.filterLabels.map(({ label, value }) => [label, value]), ['Made on', formatTimestamp(report.generatedAt)]],
    landscape: columns.length > PORTRAIT_COLUMNS,
    columns,
    sections: report.sections.map((section) => ({
      title: section.title,
      rows: [
        ...section.rows.map((row) => ({ cells: columns.map((column) => cell(column, row[column.key])), isStrong: row.isSummary === true })),
        ...(section.title && section.totals && report.sections.length > 1 ? [totalRow(`Total, ${section.title.toLowerCase()}`, section.totals)] : []),
      ],
    })),
    isEmpty: report.rowCount === 0,
    total: report.totals && totalRow('Total', report.totals),
    notes: report.notes,
  };
}

const STYLES = css`
.estimate { padding: 0.5mm 2mm; border: 0.75pt solid var(--ink); font: 600 9pt/1.4 var(--ui); vertical-align: middle; white-space: nowrap; }
.grid { font-size: 9pt; }
.wide { font-size: 8pt; }
.grid .short { white-space: nowrap; }
/* Room for one long word, so that names break between words when there are many columns. */
.grid td.text { min-width: 26mm; }
.section td { padding-top: 4mm; font-weight: 600; }
.section, .section td { break-after: avoid; }
.grid .total td { border-top: 0.75pt solid var(--ink); border-bottom: 0; font-weight: 600; }
.total { break-before: avoid; }
.grid .grand td { border-top: 1pt solid var(--ink); border-bottom: 2.5pt double var(--ink); }
.remarks { break-inside: avoid; margin-top: 6mm; font-size: 8.5pt; color: var(--soft); }`;

const tableRow = (row, style = '') => html`
<tr class="${[style, row.isStrong && 'strong', row.isTotal && 'total'].filter(Boolean).join(' ')}">${row.cells.map(({ style: cellStyle, value }) => html`<td class="${cellStyle}">${typeof value === 'string' ? words(value) : names(value)}</td>`)}</tr>`;

export function reportHtml(view) {
  const span = view.columns.length;
  const body = html`
<header class="top"><h1>${view.title}${view.isEstimate && html` <span class="estimate">Estimated</span>`}</h1><p>${words(view.businessName)}</p></header>
<dl class="facts">${view.facts.map(([label, value]) => html`<div><dt>${label}</dt><dd>${words(value)}</dd></div>`)}</dl>
<table class="${view.landscape ? 'grid wide' : 'grid'}">
<thead><tr>${view.columns.map((column) => html`<th class="${column.style}">${column.label}</th>`)}</tr></thead>
${view.sections.map((section) => html`<tbody>${section.title && html`<tr class="section"><td colspan="${span}">${section.title}</td></tr>`}${section.rows.map((row) => tableRow(row))}</tbody>`)}
<tbody class="total">${view.isEmpty && html`<tr><td colspan="${span}">No entries for these filters.</td></tr>`}${view.total && tableRow(view.total, 'grand')}</tbody>
</table>
${view.notes.length > 0 && html`<section class="remarks">${view.notes.map((note) => html`<p>${note}</p>`)}</section>`}`;
  return page({
    title: view.title, reference: view.title, note: INTERNAL_NOTE, landscape: view.landscape, styles: html`${INTERNAL_STYLES}${STYLES}`, body,
  });
}
