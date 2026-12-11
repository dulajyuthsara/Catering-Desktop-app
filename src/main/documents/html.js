/**
 * HTML for printed documents. Every value is escaped, and there is no way to mark a text as
 * safe: only the two tags below produce markup, and their fixed parts are program code.
 */

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ENTITIES[character]);

class Markup {
  #text;

  constructor(text) {
    this.#text = text;
  }

  toString() {
    return this.#text;
  }
}

/** True only for a tagged template, so a stored text can never be passed as the fixed part. */
const isTemplate = (strings) => Array.isArray(strings) && Object.isFrozen(strings) && Array.isArray(strings.raw);

function write(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Markup) return value.toString();
  if (Array.isArray(value)) return value.map(write).join('');
  if (typeof value === 'string' || typeof value === 'number') return escape(value);
  throw new TypeError(`A document cannot show a value of type ${typeof value}`);
}

/** Builds markup. Values go between tags or inside quoted attributes. */
export function html(strings, ...values) {
  if (!isTemplate(strings)) throw new TypeError('Use html as a template tag');
  return new Markup(strings.reduce((text, part, index) => {
    // Without quotes, a space in the value would start another attribute.
    if (/=\s*$/.test(strings[index - 1])) throw new TypeError('Put quotes around attribute values');
    return text + write(values[index - 1]) + part;
  }));
}

/**
 * Builds a style sheet. A value becomes a quoted CSS text, for `content`. Everything except
 * plain letters, digits and spaces is written as a number, so it cannot end the text or the tag.
 * The space after the number belongs to it and is not shown.
 */
export function css(strings, ...values) {
  if (!isTemplate(strings)) throw new TypeError('Use css as a template tag');
  const quote = (value) => `"${Array.from(String(value), (character) => (
    /[A-Za-z0-9 ]/.test(character) ? character : `\\${character.codePointAt(0).toString(16)} `
  )).join('')}"`;
  return new Markup(`<style>${strings.reduce((text, part, index) => text + quote(values[index - 1]) + part)}</style>`);
}

const SINHALA = /[\u0D80-\u0DFF]/;

/** Text that may be Sinhala. The language gives it the line height its signs need. */
export const words = (value) => (SINHALA.test(value ?? '') ? html`<span lang="si">${value}</span>` : html`${value}`);

/** English first with Sinhala beneath it. One language alone is shown alone (Q17). */
export const names = ({ en, si }) => (en && si
  ? html`${words(en)}<span class="second" lang="si">${si}</span>`
  : words(en || si));
