import { createRequire } from 'node:module';
import { formatTimestamp } from '../../shared/dates.js';

// The package entry also loads a CSV reader and other parts that are not needed here.
const Workbook = createRequire(import.meta.url)('exceljs/lib/doc/workbook.js');

const FONT = 'Calibri';
/** Comes with Windows and has Sinhala letters. */
const SINHALA_FONT = 'Nirmala UI';
const INK = 'FF1F2933';
const MUTED = 'FF5F6B76';
const HEAD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9EEF0' } };
const SECTION_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6F8F9' } };
const RULE = { style: 'thin', color: { argb: 'FFB8C2CA' } };
const MAX_WIDTH = 48;

/** Text is stored as text, so a name that begins with "=" is never a formula. */
const TYPES = {
  text: { format: '@', write: (value) => String(value ?? '') },
  date: { format: 'dd mmm yyyy', write: (value) => (value ? new Date(`${value}T00:00:00Z`) : null), width: 13 },
  month: { format: 'mmmm yyyy', write: (value) => new Date(`${value}-01T00:00:00Z`), width: 17 },
  number: { format: '#,##0', write: (value) => value ?? null, right: true },
  // The only place where cents become rupees as a number: Excel has no integer money.
  money: { format: '#,##0.00;[Red]-#,##0.00', write: (value) => (value === null || value === undefined ? null : value / 100), right: true, width: 16 },
  percent: { format: '0.00"%"', write: (value) => value ?? null, right: true, width: 10 },
};

/** A name takes two columns, so staff can sort by either language. */
function sheetColumns(columns, currencySymbol) {
  return columns.flatMap((column) => {
    if (column.type === 'name') {
      return [
        { ...column, type: 'text', read: (row) => row[column.key]?.en },
        { ...column, type: 'text', label: `${column.label} (Sinhala)`, read: (row) => row[column.key]?.si },
      ];
    }
    return [{
      ...column, label: column.type === 'money' ? `${column.label} (${currencySymbol})` : column.label, read: (row) => row[column.key],
    }];
  });
}

const hasSinhala = (value) => typeof value === 'string' && /[\u0D80-\u0DFF]/.test(value);

/** Writes the report that is on the screen: the same rows, the same totals, as real numbers and dates. */
export async function buildWorkbook(report) {
  const workbook = new Workbook();
  workbook.creator = report.businessName;
  workbook.created = new Date(report.generatedAt);
  const sheet = workbook.addWorksheet(report.title.replace(/[\\/*?:[\]]/g, ' ').slice(0, 31), {
    pageSetup: {
      paperSize: 9, orientation: report.columns.length > 6 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: 'Page &P of &N' },
  });
  const columns = sheetColumns(report.columns, report.currencySymbol);

  const line = (value, font = {}) => {
    const row = sheet.addRow([]);
    const cell = row.getCell(1);
    cell.value = value;
    cell.numFmt = '@';
    cell.font = { name: hasSinhala(value) ? SINHALA_FONT : FONT, size: 11, color: { argb: INK }, ...font };
    return row;
  };

  line(report.businessName, { bold: true });
  line(report.isEstimate ? `${report.title} (estimated)` : report.title, { bold: true, size: 16 });
  for (const { label, value } of report.filterLabels) line(`${label}: ${value}`);
  line(`Made on ${formatTimestamp(report.generatedAt)}`, { color: { argb: MUTED } });
  sheet.addRow([]);

  const head = sheet.addRow(columns.map((column) => column.label));
  head.eachCell((cell, index) => {
    const column = columns[index - 1];
    cell.font = { name: FONT, size: 11, bold: true, color: { argb: INK } };
    cell.fill = HEAD_FILL;
    cell.border = { bottom: RULE };
    cell.alignment = { horizontal: TYPES[column.type].right ? 'right' : 'left', vertical: 'middle', wrapText: true };
  });
  sheet.views = [{ state: 'frozen', ySplit: head.number }];
  sheet.pageSetup.printTitlesRow = `${head.number}:${head.number}`;

  const write = (row, { bold = false, only = null } = {}) => {
    const target = sheet.addRow([]);
    columns.forEach((column, index) => {
      if (only && !only(column)) return;
      const type = TYPES[column.type];
      const value = type.write(column.read(row));
      const cell = target.getCell(index + 1);
      cell.value = value;
      cell.numFmt = type.format;
      cell.font = { name: hasSinhala(value) ? SINHALA_FONT : FONT, size: 11, bold, color: { argb: INK } };
      cell.alignment = { horizontal: type.right ? 'right' : 'left', vertical: 'top' };
    });
    return target;
  };

  const writeTotals = (label, totals) => {
    const target = write(totals, { bold: true, only: (column) => Object.hasOwn(totals, column.key) });
    const first = target.getCell(1);
    if (first.value === null) {
      first.value = label;
      first.font = { name: FONT, size: 11, bold: true, color: { argb: INK } };
    }
    for (let index = 1; index <= columns.length; index += 1) target.getCell(index).border = { top: RULE };
  };

  for (const section of report.sections) {
    if (section.title) {
      const title = line(section.title, { bold: true });
      for (let index = 1; index <= columns.length; index += 1) title.getCell(index).fill = SECTION_FILL;
    }
    for (const row of section.rows) write(row, { bold: row.isSummary === true });
    if (section.title && section.totals && report.sections.length > 1) writeTotals(`Total, ${section.title.toLowerCase()}`, section.totals);
  }
  if (report.rowCount === 0) line('No entries for these filters.', { color: { argb: MUTED } });
  if (report.totals) writeTotals('Total', report.totals);
  if (report.sections.length === 1 && report.rowCount > 0) {
    const last = head.number + report.sections[0].rows.length + (report.sections[0].title ? 1 : 0);
    sheet.autoFilter = { from: { row: head.number, column: 1 }, to: { row: last, column: columns.length } };
  }
  if (report.notes.length > 0) sheet.addRow([]);
  for (const note of report.notes) line(note, { color: { argb: MUTED } });

  columns.forEach((column, index) => {
    const lengths = report.sections.flatMap((section) => section.rows).map((row) => String(column.read(row) ?? '').length);
    const needed = lengths.reduce((longest, length) => Math.max(longest, length), Math.min(column.label.length, 18));
    sheet.getColumn(index + 1).width = TYPES[column.type].width ?? Math.min(needed + 3, MAX_WIDTH);
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
