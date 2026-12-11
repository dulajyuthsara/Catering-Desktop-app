/** Hash routes: pure functions, so they are tested without a browser. */

/** "#/items/12?tab=stock" -> { path: "/items/12", query: { tab: "stock" } } */
export function parseHash(hash) {
  const text = String(hash ?? '').replace(/^#/, '') || '/';
  const [rawPath, rawQuery = ''] = text.split('?');
  const path = `/${rawPath.split('/').filter(Boolean).join('/')}`;
  const query = {};
  for (const [key, value] of new URLSearchParams(rawQuery)) query[key] = value;
  return { path, query };
}

export function buildHash(path, query = {}) {
  const entries = Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== '');
  const search = new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString();
  return `#${path}${search ? `?${search}` : ''}`;
}

/** Matches "/items/:id" against "/items/12". Returns the parameters, or null. */
export function matchPath(pattern, path) {
  const wanted = pattern.split('/').filter(Boolean);
  const actual = path.split('/').filter(Boolean);
  if (wanted.length !== actual.length) return null;
  const params = {};
  for (let index = 0; index < wanted.length; index += 1) {
    if (wanted[index].startsWith(':')) {
      try { params[wanted[index].slice(1)] = decodeURIComponent(actual[index]); } catch { return null; }
    } else if (wanted[index] !== actual[index]) return null;
  }
  return params;
}

/** Literal routes beat parameter routes: "/items/categories" before "/items/:id". */
export function findRoute(routes, path) {
  const ranked = [...routes].sort((a, b) => parameterCount(a.path) - parameterCount(b.path));
  for (const route of ranked) {
    const params = matchPath(route.path, path);
    if (params) return { route, params };
  }
  return null;
}

const parameterCount = (pattern) => pattern.split('/').filter((part) => part.startsWith(':')).length;

/** The first part of a path, which names the page group: "/items/12" -> "items". */
export const groupOf = (path) => path.split('/').filter(Boolean)[0] ?? '';
