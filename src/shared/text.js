/**
 * Text handling shared by input, storage and search (Q17).
 *
 * The zero-width joiner U+200D is part of correct Sinhala spelling, so cleaning
 * removes characters from explicit lists and never with a broad "invisible" class.
 */

// C0 and C1 controls except tab and newline, plus the byte order mark.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\uFEFF]/g;
// Bidirectional overrides and isolates can disguise what a name says.
const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;
const JOINERS = /[\u200C\u200D]/g;

/** One line of text as it should be stored: NFC, no control characters, trimmed. */
export function cleanLine(value) {
  return cleanText(value).replace(/\s*[\n\t]\s*/g, ' ').trim();
}

/** Text that may contain line breaks: notes, addresses, terms. */
export function cleanText(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARACTERS, '')
    .replace(BIDI_CONTROLS, '')
    .normalize('NFC')
    .trim();
}

/** The form used only for matching: joiners removed, spaces collapsed, lower case. */
export function searchKey(...values) {
  return values
    .filter(Boolean)
    .map((value) => cleanLine(value).replace(JOINERS, '').toLowerCase().replace(/\s+/g, ' '))
    .join(' | ');
}

/** Escapes LIKE wildcards. Use with `LIKE ? ESCAPE '\'`. */
export function likePattern(term) {
  return `%${searchKey(term).replace(/[\\%_]/g, '\\$&')}%`;
}

/** Digits only, with the Sri Lankan country code reduced to a leading zero. */
export function phoneKey(value) {
  const digits = String(value ?? '').replace(/\D/g, '').replace(/^00/, '');
  return digits.length === 11 && digits.startsWith('94') ? `0${digits.slice(2)}` : digits;
}

/** The name to show when there is room for one line: English first, else Sinhala. */
export function displayName(record) {
  return record.nameEn || record.nameSi || '';
}

/** Both names for pickers, documents and exports: "Plates · පිඟන්". */
export function fullName(record) {
  return [record.nameEn, record.nameSi].filter(Boolean).join(' · ');
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count.toLocaleString('en-US')} ${count === 1 ? singular : plural}`;
}
