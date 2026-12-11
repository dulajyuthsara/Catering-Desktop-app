/** The application frame: skip link, sidebar, page header, notices, and the scrolling content region. */
import { banner } from '../components/banner.js';
import { renderPageHeader } from '../components/page-header.js';
import { h } from '../lib/dom.js';
import { onEvent } from '../lib/api.js';
import { listenForClose } from '../lib/guard.js';
import { createRouter } from '../lib/router.js';
import { setToday } from '../lib/session.js';
import { installShortcuts } from '../lib/shortcuts.js';
import { renderMessage } from '../pages/message-page.js';
import { resolveRoute } from '../pages/registry.js';
import { createSidebar } from './sidebar.js';

/** Notices wait here until the shell exists: "Setup is done...", "Data restored...". */
const pendingNotices = [];
export const queueNotice = (notice) => pendingNotices.push(notice);

export function mountShell(root) {
  const shell = h('div', { class: 'shell' });
  const header = h('header', { class: 'page-header' });
  const notices = h('div', { class: 'notice-strip' });
  const main = h('main', { class: 'content', id: 'main', tabindex: '-1' });

  const sidebar = createSidebar({
    shell,
    navigate: (route) => router.navigate(route),
    onSessionChange: () => router.reload(),
  });
  shell.append(sidebar.el, h('div', { class: 'main-col' }, header, notices, main));
  root.replaceChildren(h('a', { class: 'skip-link', href: '#main', onClick: (event) => { event.preventDefault(); main.focus(); } }, 'Skip to main content'), shell);

  const router = createRouter({
    main,
    setHeader: (spec) => {
      renderPageHeader(header, spec);
      document.title = `${typeof spec.title === 'string' ? spec.title : ''} - Lakshitha Catering`;
    },
    resolve: resolveRoute,
    onNavigated: (path) => {
      sidebar.setActive(path);
      notices.replaceChildren();
      showNotices();
    },
    renderMessage: (target, result) => renderMessage(target, result, { retry: () => router.reload(), goHome: () => router.navigate('/dashboard') }),
  });

  function showNotices() {
    const next = pendingNotices.splice(0);
    for (const notice of next) {
      notices.append(banner({ ...notice, dismissible: true }));
    }
  }

  installShortcuts({ onToggleSidebar: () => sidebar.toggle() });
  listenForClose();
  onEvent('navigate', ({ route } = {}) => { if (route) router.navigate(route); });
  onEvent('data-changed', () => sidebar.refreshBadges());
  onEvent('day-changed', ({ today } = {}) => { if (today) setToday(today); sidebar.refreshBadges(); });

  sidebar.refreshBadges();
  sidebar.refreshBackup();
  router.start();
  return { router, sidebar };
}
