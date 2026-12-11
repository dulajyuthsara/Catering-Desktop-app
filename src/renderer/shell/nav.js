/** The navigation, in the order of the work (UI document section 5). One list, one place to change it. */

/** badge: which field of dashboard.badges() feeds the number. */
export const NAV = [
  { id: 'top', items: [{ id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', route: '/dashboard' }] },
  {
    id: 'bookings', label: 'Bookings', items: [
      { id: 'bookings', label: 'Bookings', icon: 'clipboard-list', route: '/bookings' },
      { id: 'calendar', label: 'Calendar', icon: 'calendar-days', route: '/calendar' },
      { id: 'customers', label: 'Customers', icon: 'users', route: '/customers' },
    ],
  },
  {
    id: 'equipment', label: 'Equipment', items: [
      { id: 'dispatch', label: 'Send out', icon: 'truck', route: '/rentals/dispatch', badge: 'dispatch' },
      { id: 'returns', label: 'Collect back', icon: 'package-check', route: '/rentals/returns', badge: 'returns' },
      { id: 'losses', label: 'Missing & damaged', icon: 'triangle-alert', route: '/rentals/losses', badge: 'losses' },
      { id: 'items', label: 'Rental items', icon: 'package', route: '/items' },
      { id: 'sets', label: 'Equipment sets', icon: 'boxes', route: '/items/sets' },
      { id: 'categories', label: 'Item categories', icon: 'tags', route: '/items/categories' },
    ],
  },
  {
    id: 'food', label: 'Food', items: [
      { id: 'menu', label: 'Food menu', icon: 'utensils', route: '/menu' },
      { id: 'costing', label: 'Menu costing', icon: 'calculator', route: '/costing' },
    ],
  },
  {
    id: 'money', label: 'Money', items: [
      { id: 'invoices', label: 'Invoices', icon: 'file-text', route: '/invoices' },
      { id: 'payments', label: 'Payments', icon: 'banknote', route: '/payments' },
      { id: 'expenses', label: 'Expenses', icon: 'receipt', route: '/expenses' },
      { id: 'accounting', label: 'Accounting', icon: 'book-open', route: '/accounting' },
      { id: 'reports', label: 'Reports', icon: 'chart-column', route: '/reports' },
    ],
  },
  {
    id: 'system', label: 'System', items: [
      { id: 'activity', label: 'Activity log', icon: 'history', route: '/activity' },
      { id: 'backup', label: 'Backup & restore', icon: 'hard-drive', route: '/backup', badge: 'backup' },
      { id: 'settings', label: 'Settings', icon: 'settings', route: '/settings' },
    ],
  },
];

/** The item that owns a path: the longest matching route wins, so /items/categories beats /items. */
export function activeNavId(path) {
  let best = null;
  for (const group of NAV) {
    for (const item of group.items) {
      if ((path === item.route || path.startsWith(`${item.route}/`)) && (!best || item.route.length > best.route.length)) best = item;
    }
  }
  return best?.id ?? null;
}
