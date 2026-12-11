/** Sidebar: brand, navigation groups, badges, backup status line, operator chip. */
import { api, ApiError, onEvent } from '../lib/api.js';
import { h, icon } from '../lib/dom.js';
import { onSession, session, setSession } from '../lib/session.js';
import { formatTimestamp } from '../lib/format.js';
import { iconButton } from '../components/buttons.js';
import { openMenu } from '../components/menu.js';
import { toast } from '../components/toast.js';
import { activeNavId, NAV } from './nav.js';

const store = {
  get: (key, fallback) => { try { return JSON.parse(localStorage.getItem(`ui.${key}`)) ?? fallback; } catch { return fallback; } },
  set: (key, value) => { try { localStorage.setItem(`ui.${key}`, JSON.stringify(value)); } catch { /* storage may be unavailable */ } },
};

/** The single function that fills the badges. Page code never calls the counters itself. */
export async function loadBadges() {
  const fn = globalThis.window?.api?.dashboard?.badges;
  if (typeof fn !== 'function') return null;
  const result = await api.raw('dashboard', 'badges', {});
  return result.ok ? result.data : null;
}

/**
 * @param {{shell: HTMLElement, navigate: (route: string) => void, onSessionChange: () => void}} options
 * Returns { el, setActive(path), refreshBadges(), refreshBackup(), toggle(), dispose() }.
 */
export function createSidebar({ shell, navigate, onSessionChange }) {
  const manualCollapsed = store.get('sidebar', null);
  let collapsed = manualCollapsed ?? window.innerWidth < 1180;
  const collapsedGroups = new Set(store.get('navGroups', window.innerHeight < 760 ? ['system'] : []));
  const links = new Map();
  const badges = new Map();
  const groupBodies = new Map();
  const groupHeads = new Map();

  const toggleButton = iconButton({ icon: 'panel-left-close', label: 'Collapse the menu (Ctrl+B)', className: 'sidebar__toggle', onClick: () => toggle() });
  const brand = h('div', { class: 'sidebar__brand' });
  const paintBrand = () => brand.replaceChildren(
    ...(session.logoUrl ? [h('img', { class: 'sidebar__logo', src: session.logoUrl, alt: '' })] : []),
    h('span', { class: 'sidebar__name', title: session.businessName }, session.businessName), toggleButton);

  function paintCollapse() {
    shell.classList.toggle('is-collapsed', collapsed);
    toggleButton.replaceChildren(icon(collapsed ? 'panel-left-open' : 'panel-left-close'));
    toggleButton.setAttribute('aria-label', collapsed ? 'Expand the menu (Ctrl+B)' : 'Collapse the menu (Ctrl+B)');
    for (const [id, body] of groupBodies) {
      const hidden = collapsedGroups.has(id) && !collapsed;
      body.hidden = hidden;
      groupHeads.get(id)?.setAttribute('aria-expanded', String(!hidden));
    }
  }
  function toggle() {
    collapsed = !collapsed;
    store.set('sidebar', collapsed);
    paintCollapse();
  }
  const onResize = () => { if (store.get('sidebar', null) === null) { collapsed = window.innerWidth < 1180; paintCollapse(); } };
  window.addEventListener('resize', onResize);

  const nav = h('nav', { class: 'sidebar__nav', 'aria-label': 'Main menu' }, NAV.map((group) => {
    const items = group.items.map((item) => {
      // The number is for the eye. A screen reader hears the link's name, then "3 to collect" as its description,
      // instead of "Collect back3".
      const badge = h('span', { class: 'nav-badge', hidden: true, 'aria-hidden': 'true' });
      const said = h('span', { id: `nav-badge-${item.id}`, hidden: true });
      badges.set(item.id, { badge, said });
      const link = h('a', { class: 'nav-item', href: `#${item.route}`, 'data-tip': item.label },
        icon(item.icon, { size: 18 }), h('span', { class: 'nav-item__label' }, item.label), badge, said);
      link.title = collapsed ? item.label : '';
      links.set(item.id, link);
      return link;
    });
    if (!group.label) return h('div', { class: 'nav-group' }, items);
    const head = h('button', {
      class: 'nav-group__head', type: 'button', 'aria-expanded': 'true',
      onClick: () => {
        if (collapsedGroups.has(group.id)) collapsedGroups.delete(group.id); else collapsedGroups.add(group.id);
        store.set('navGroups', [...collapsedGroups]);
        paintCollapse();
      },
    }, group.label, icon('chevron-down', { size: 14 }));
    const body = h('div', { class: 'nav-group__items' }, items);
    groupHeads.set(group.id, head);
    groupBodies.set(group.id, body);
    return h('div', { class: 'nav-group' }, head, body);
  }));

  const backupLine = h('div', { class: 'backup-line', 'aria-live': 'polite' });
  const chipName = h('span', { class: 'operator-chip__name' });
  const chipInitial = h('span', { class: 'operator-chip__initial', 'aria-hidden': 'true' });
  const chip = h('button', { class: 'operator-chip', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false' },
    icon('user-round', { size: 18 }),
    h('span', { class: 'operator-chip__text' }, h('span', { class: 'operator-chip__label' }, 'Working as'), chipName),
    chipInitial, icon('chevron-up', { size: 16 }));

  function paintOperator() {
    const name = session.operator?.name ?? '';
    chipName.textContent = name;
    chipInitial.textContent = [...name][0] ?? '?';
    chip.setAttribute('aria-label', `Working as ${name}. Change who is working`);
  }

  async function switchTo(operatorId) {
    try {
      await api.session.select({ operatorId });
      setSession(await api.app.bootstrap());
      onSessionChange();
      toast(`Now working as ${session.operator?.name}.`);
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not change the name.');
    }
  }

  chip.addEventListener('click', () => {
    const items = [];
    if (session.signInRequired) {
      items.push({
        label: 'Sign out', icon: 'lock',
        onSelect: async () => { await api.raw('session', 'signOut', {}); window.location.reload(); },
      });
    } else {
      for (const operator of session.operators) {
        items.push({ label: operator.name, checked: operator.id === session.operator?.id, onSelect: () => switchTo(operator.id) });
      }
      items.push({ separator: true });
    }
    items.push({ label: 'Manage staff names', icon: 'settings', onSelect: () => navigate('/settings?tab=staff') });
    openMenu(chip, items, { direction: 'up', label: 'Who is working' });
  });

  const element = h('aside', { class: 'sidebar' }, brand, nav, backupLine, h('div', { class: 'sidebar__foot' }, chip));
  const paintSession = () => { paintBrand(); paintOperator(); };
  paintCollapse();
  paintSession();
  const stopSession = onSession(paintSession); // Settings change the name, the logo and the people

  const BADGE_TEXT = {
    dispatch: (d) => ({ count: d.dispatch, tone: 'neutral', label: 'to send out' }),
    returns: (d) => ({ count: d.returns, tone: d.overdue > 0 ? 'danger' : 'neutral', label: d.overdue > 0 ? `to collect, ${d.overdue} overdue` : 'to collect' }),
    losses: (d) => ({ count: d.losses, tone: 'danger', label: 'missing or damaged, not settled' }),
    backup: (d) => ({ count: d.backup ? '!' : 0, tone: d.backup === 'danger' ? 'danger' : 'warning', label: d.backup === 'danger' ? 'backup needs attention' : 'backup warning' }),
  };

  const api2 = {
    el: element,
    toggle,
    setActive(path) {
      const active = activeNavId(path);
      // The menu always shows where you are, so a closed group opens when one of its pages does.
      const group = NAV.find(({ items }) => items.some((item) => item.id === active));
      if (group && collapsedGroups.delete(group.id)) paintCollapse();
      for (const [id, link] of links) {
        if (id === active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
      }
      // On a small screen the lower groups are below the fold, also after a link from another page.
      links.get(active)?.scrollIntoView({ block: 'nearest' });
    },
    async refreshBadges() {
      const data = await loadBadges();
      for (const item of NAV.flatMap((group) => group.items)) {
        if (!item.badge) continue;
        const { badge, said } = badges.get(item.id);
        const link = links.get(item.id);
        const info = data ? BADGE_TEXT[item.badge](data) : { count: 0 };
        const show = Boolean(info.count);
        badge.hidden = !show;
        if (!show) { said.textContent = ''; link.removeAttribute('aria-describedby'); continue; }
        badge.textContent = String(info.count);
        badge.className = `nav-badge ${info.tone === 'danger' ? 'nav-badge--danger' : ''}`;
        said.textContent = info.count === '!' ? info.label : `${info.count} ${info.label}`;
        link.setAttribute('aria-describedby', said.id);
      }
    },
    /** Says only what the backup status reports. Never "synced" or "in the cloud" (S-08). */
    async refreshBackup() {
      const result = await api.raw('backup', 'status', {});
      if (!result.ok) { backupLine.hidden = true; return; }
      const status = result.data;
      backupLine.hidden = false;
      const last = status.local?.lastSuccess;
      const level = status.attention?.level;
      backupLine.classList.toggle('backup-line--bad', level === 'danger');
      const text = last
        ? `Backed up ${formatTimestamp(last.finishedAt).replace(` ${session.today.slice(0, 4)},`, ',')}, checked${level === 'danger' ? '. Needs attention' : ''}`
        : 'No backup yet';
      backupLine.textContent = text;
      backupLine.title = text; // one line in the menu; the whole text is here and in the text itself
    },
    dispose() { window.removeEventListener('resize', onResize); stopSession(); },
  };
  onEvent('backup-changed', () => { api2.refreshBackup(); api2.refreshBadges(); });
  return api2;
}
