import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const SCHEME = 'app';
export const START_URL = 'app://ui/';

/**
 * Registered before Electron is ready. `corsEnabled` lets a document use the bundled fonts,
 * which a browser always loads as a cross-origin request. Each response still decides who
 * may read it, and only fonts say yes.
 */
export const SCHEME_PRIVILEGES = {
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
};

/** Nothing is loaded from the internet, and no inline script ever runs (S-01, S-02). */
export const UI_POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data: blob:",
  "connect-src 'self'", 'frame-src app://document', "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

/** Invoices and dispatch notes. They contain text typed by staff, so no script may run at all. */
export const DOCUMENT_POLICY = [
  "default-src 'none'", "script-src 'none'", "style-src 'unsafe-inline'", 'font-src app://ui', 'img-src app://ui',
  "base-uri 'none'", "form-action 'none'", 'frame-ancestors app://ui',
].join('; ');

/** A file type that is not listed is not served. */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const MAX_DOCUMENTS = 20;

/**
 * Documents for preview and printing. They hold customer details, so they stay in memory
 * behind an address that cannot be guessed, and the oldest is dropped first.
 */
export function createDocumentStore(limit = MAX_DOCUMENTS) {
  const documents = new Map();
  return {
    put(html) {
      const token = randomBytes(24).toString('hex');
      documents.set(token, html);
      if (documents.size > limit) documents.delete(documents.keys().next().value);
      return `${SCHEME}://document/${token}`;
    },
    get: (token) => documents.get(token) ?? null,
    clear: () => documents.clear(),
  };
}

export const isInterfaceUrl = (url) => hostOf(url) === 'ui';
export const isDocumentUrl = (url) => hostOf(url) === 'document';

export const logoUrl = (hash) => (hash ? `${START_URL}logo/${hash}` : null);

function hostOf(url) {
  const parsed = URL.parse(url);
  return parsed?.protocol === `${SCHEME}:` && parsed.port === '' ? parsed.host : null;
}

/**
 * Turns an address into a file inside `root`, or null. The check is on the final path, so it
 * does not matter how a way out of the folder was written.
 */
export function fileInside(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (/[\\:\0]/.test(decoded)) return null;
  const file = path.resolve(root, `.${decoded.startsWith('/') ? '' : '/'}${decoded}`);
  return file.startsWith(root + path.sep) ? file : null;
}

/** Answers every `app://` request. Plain Node, so the tests use the real code. */
export function createProtocolHandler({
  documents, findLogo, logger, rendererDir = path.join(SOURCE, 'renderer'), sharedDir = path.join(SOURCE, 'shared'),
}) {
  const roots = [['/shared/', path.resolve(sharedDir)], ['/', path.resolve(rendererDir)]];

  async function serveFile(pathname) {
    const [prefix, root] = roots.find(([start]) => pathname.startsWith(start));
    const file = fileInside(root, pathname === '/' ? '/index.html' : pathname.slice(prefix.length - 1));
    const type = file && TYPES[path.extname(file).toLowerCase()];
    if (!type) return respond(404);
    try {
      // Fonts only. Documents have another origin and need this to show Sinhala text.
      const extra = type.startsWith('font/') ? { 'Access-Control-Allow-Origin': '*' } : {};
      return respond(200, await readFile(file), { 'Content-Type': type, 'Cache-Control': 'no-cache', ...extra });
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
      logger.warn('A program file is missing', { file: path.basename(file) });
      return respond(404);
    }
  }

  function serveLogo(hash) {
    const logo = /^[0-9a-f]{64}$/.test(hash) ? findLogo(hash) : null;
    return logo ? respond(200, logo.bytes, { 'Content-Type': logo.mime, 'Cache-Control': 'no-cache' }) : respond(404);
  }

  function serveDocument(token) {
    const html = documents.get(token);
    return html === null
      ? respond(404, null, {}, DOCUMENT_POLICY)
      : respond(200, html, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' }, DOCUMENT_POLICY);
  }

  return async function handle(request) {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') return respond(405);
      const { pathname } = new URL(request.url);
      if (isDocumentUrl(request.url)) return serveDocument(pathname.slice(1));
      if (!isInterfaceUrl(request.url)) return respond(404);
      if (pathname.startsWith('/logo/')) return serveLogo(pathname.slice('/logo/'.length));
      return await serveFile(pathname || '/');
    } catch (error) {
      logger.error('A program file could not be read', { code: error.code, stack: error.stack });
      return respond(500);
    }
  };
}

/** The policy is on every response, including refusals. */
function respond(status, body = null, headers = {}, policy = UI_POLICY) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}
