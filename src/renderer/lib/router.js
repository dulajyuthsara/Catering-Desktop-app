/**
 * Hash routes with parameters, a page lifecycle (mount / unmount), and view state kept while the
 * program is open: filters and scroll position survive a visit to a record and back.
 *
 * A page is `{ path: '/items/:id', title, mount(ctx) }`. mount may be async and may return a
 * function (or { unmount }) that cleans up. Everything registered through ctx is removed for you.
 */
import { canLeave, refreshGuard, registerGuard } from './guard.js';
import { onEvent } from './api.js';
import { buildHash, parseHash } from './route-match.js';
import { shortcuts } from './shortcuts.js';

/**
 * @param {{main: HTMLElement, setHeader: (spec: object) => void, resolve: (path: string) => Promise<object>,
 *   onNavigated: (path: string) => void, renderMessage: (main: HTMLElement, result: object) => void}} options
 */
export function createRouter({ main, setHeader, resolve, onNavigated, renderMessage }) {
  const viewState = new Map();
  const scrolls = new Map();
  let current = null; // { hash, path, cleanup[] , token }
  let currentHash = '';
  let token = 0;

  /** "bookings/12", "/bookings/12" and "#/bookings/12?x=1" all work (notifications send the first form). */
  const normalize = (target) => {
    const text = String(target).replace(/^#/, '');
    return `#${text.startsWith('/') ? text : `/${text}`}`;
  };

  async function navigate(target, { replace = false } = {}) {
    const hash = normalize(typeof target === 'object' ? buildHash(target.path, target.query) : target);
    if (hash === location.hash) { await render(); return true; }
    if (!(await canLeave())) return false;
    discardGuards();
    if (replace) { history.replaceState(null, '', hash); await render(); } else location.hash = hash;
    return true;
  }

  let guardRemovers = [];
  const discardGuards = () => { for (const remove of guardRemovers) remove(); guardRemovers = []; };

  async function onHashChange() {
    if (location.hash === currentHash) return;
    const next = location.hash;
    if (!(await canLeave())) {
      // Put the address back, and stay where the person was.
      history.replaceState(null, '', currentHash || '#/');
      return;
    }
    discardGuards();
    history.replaceState(null, '', next);
    await render();
  }

  async function render() {
    const mine = (token += 1);
    const { path, query } = parseHash(location.hash);
    const hash = location.hash || `#${path}`;
    if (current) {
      scrolls.set(current.hash, main.scrollTop);
      for (const cleanup of current.cleanup.reverse()) { try { cleanup(); } catch (error) { console.error(error); } }
    }
    shortcuts.clear();
    const cleanup = [];
    current = { hash, path, cleanup };
    currentHash = location.hash;
    main.replaceChildren();
    main.scrollTop = 0;
    onNavigated(path);

    const result = await resolve(path);
    if (mine !== token) return;
    if (!result.route) {
      setHeader({ title: result.title ?? 'Not found' });
      renderMessage(main, result);
      return;
    }
    const { route, params } = result;
    const states = viewState.get(route.path) ?? {};
    viewState.set(route.path, states);
    const controller = new AbortController();
    cleanup.push(() => controller.abort());
    setHeader({ title: route.title ?? '' });

    const ctx = {
      path, params, query, main, state: states, signal: controller.signal,
      setHeader: (spec) => { if (mine === token) setHeader(spec); },
      isCurrent: () => mine === token,
      navigate,
      /** Listen for data-changed, backup-changed, day-changed. Removed when the page goes away. */
      on(name, handler) { const stop = onEvent(name, handler); cleanup.push(stop); return stop; },
      shortcuts: {
        set(name, fn) { const remove = shortcuts.set(name, fn); cleanup.push(remove); return remove; },
      },
      /** ctx.guard(() => form.isDirty()): asks before leaving while it returns true. */
      guard(check) { const remove = registerGuard(check); guardRemovers.push(remove); cleanup.push(remove); return remove; },
      /** The same page now has another address: a new booking was saved and got its number. Nothing is loaded again. */
      rename(target) {
        if (mine !== token) return;
        const next = normalize(target);
        history.replaceState(null, '', next);
        currentHash = next;
        current.hash = next;
      },
      restoreScroll() { requestAnimationFrame(() => { if (mine === token) main.scrollTop = scrolls.get(hash) ?? 0; }); },
    };
    try {
      const out = await route.mount(ctx);
      if (typeof out === 'function') cleanup.push(out);
      else if (out?.unmount) cleanup.push(() => out.unmount());
      if (mine !== token) { for (const run of cleanup.splice(0).reverse()) run(); return; }
      ctx.restoreScroll();
      main.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    } catch (error) {
      console.error(error);
      renderMessage(main, { error });
    }
    refreshGuard();
  }

  return {
    start() {
      if (!location.hash) history.replaceState(null, '', '#/dashboard');
      window.addEventListener('hashchange', onHashChange);
      return render();
    },
    navigate,
    reload: render,
    current: () => current?.path ?? '/',
  };
}
