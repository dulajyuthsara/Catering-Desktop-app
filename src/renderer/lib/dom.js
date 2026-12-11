/**
 * The only way pages create elements. Text always becomes a text node, never HTML, so a
 * hostile name such as <img src=x onerror=alert(1)> is shown as plain text.
 */
import { ICON_NODES } from '../assets/icons.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const URL_ATTRIBUTES = new Set(['href', 'src', 'action', 'formaction', 'xlink:href']);
const PROPERTY_ATTRIBUTES = new Set(['value', 'checked', 'selected', 'disabled', 'indeterminate', 'readOnly', 'multiple']);
const FORBIDDEN = new Set(['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'srcdoc']);

/** Refuses script and data addresses that could come from stored text. Images may be data: pictures. */
export function isSafeUrl(value, { image = false } = {}) {
  // Browsers ignore spaces and control characters inside a scheme, so remove them before looking.
  const compact = [...String(value)].filter((char) => {
    const code = char.charCodeAt(0);
    return code > 32 && (code < 127 || code > 159);
  }).join("").toLowerCase();
  if (/^(javascript|vbscript):/.test(compact)) return false;
  if (compact.startsWith('data:')) return image && /^data:image\/(png|jpeg|gif|webp);/.test(compact);
  return true;
}

function appendChildren(parent, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false || child === true) continue;
    if (Array.isArray(child)) appendChildren(parent, child);
    else if (child instanceof Node) parent.append(child);
    else parent.append(document.createTextNode(String(child)));
  }
}

function applyProps(element, props, isSvg) {
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false && !PROPERTY_ATTRIBUTES.has(key)) continue;
    if (FORBIDDEN.has(key)) throw new Error(`h(): ${key} is not allowed. Pass text as a child.`);
    if (key === 'class' || key === 'className') {
      const text = Array.isArray(value) ? value.filter(Boolean).join(' ') : value;
      if (isSvg) element.setAttribute('class', text); else element.className = text;
    } else if (key === 'style' && typeof value === 'object') {
      for (const [name, style] of Object.entries(value)) {
        if (name.startsWith('--')) element.style.setProperty(name, style); else element.style[name] = style;
      }
    } else if (key === 'dataset') {
      Object.assign(element.dataset, value);
    } else if (/^on[A-Z]/.test(key) && typeof value === 'function') {
      element.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (PROPERTY_ATTRIBUTES.has(key) && !isSvg) {
      element[key] = value;
    } else if (key === 'textContent') {
      element.textContent = String(value);
    } else {
      const text = value === true ? '' : String(value);
      if (URL_ATTRIBUTES.has(key) && !isSafeUrl(text, { image: element.localName === 'img' })) continue;
      element.setAttribute(key, text);
    }
  }
}

/** h('button', { class: 'btn', onClick }, 'Save') */
export function h(tag, props, ...children) {
  const isSvg = tag.startsWith('svg:') || tag === 'svg';
  const name = tag.replace(/^svg:/, '');
  const element = isSvg ? document.createElementNS(SVG_NS, name) : document.createElement(name);
  if (props && typeof props === 'object' && !(props instanceof Node) && !Array.isArray(props)) {
    applyProps(element, props, isSvg);
  } else if (props !== undefined && props !== null) {
    children.unshift(props);
  }
  appendChildren(element, children);
  return element;
}

/** A Lucide icon, 16px inline or 18px in navigation. Decorative unless given a label. */
export function icon(name, { size = 16, label = '', className = '' } = {}) {
  const nodes = ICON_NODES[name];
  if (!nodes) throw new Error(`Unknown icon: ${name}`);
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries({
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  })) svg.setAttribute(key, String(value));
  svg.setAttribute('class', `icon ${className}`.trim());
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  for (const [shape, attributes] of nodes) {
    const part = document.createElementNS(SVG_NS, shape);
    for (const [key, value] of Object.entries(attributes)) part.setAttribute(key, value);
    svg.append(part);
  }
  return svg;
}

let counter = 0;
/** A unique id for label and description links. */
export const uid = (prefix = 'id') => `${prefix}-${(counter += 1)}`;

export function clear(element) {
  element.replaceChildren();
  return element;
}

/** Elements that can take focus, in tab order, for traps and focus returns. */
export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusableIn(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((element) => element.offsetParent !== null || element === document.activeElement);
}

export function debounce(fn, wait) {
  let timer = 0;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  wrapped.cancel = () => clearTimeout(timer);
  return wrapped;
}

/** Text for a screen reader that is not shown. */
export const visuallyHidden = (text) => h('span', { class: 'sr-only' }, text);
