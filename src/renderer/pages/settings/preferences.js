/**
 * Reminders, stock warnings and printing (SCREENS 23, PC-05, PC-13, Q13, PC-21). Printing has no setting: the Windows 11
 * print window ignores a preselected printer, so the program promises nothing about which printer is used.
 */
import { formatTime } from '/shared/dates.js';
import { banner } from '../../components/banner.js';
import { checkField, quantityField, selectField } from '../../components/fields.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { refreshSession, sectionForm } from './shared.js';

const TIMES = ['06:00', '07:00', '08:00', '09:00', '10:00', '12:00'];

export function buildReminders(ctx, data, { reload }) {
  const { preferences } = data;
  const times = TIMES.includes(preferences.notificationTime) ? TIMES : [...TIMES, preferences.notificationTime].sort();
  const fields = {
    reminderDaysBefore: quantityField({ name: 'reminderDaysBefore', label: 'Remind me before equipment is due back', value: preferences.reminderDaysBefore, min: 0, max: 14, unit: 'days before', maxMessage: 'Enter 14 or fewer.', required: 'Enter 0 to 14.', hint: 'Equipment due today and overdue is always shown.' }),
    missingDeadlineDays: quantityField({ name: 'missingDeadlineDays', label: 'Return or pay by, for missing equipment', value: preferences.missingDeadlineDays, min: 1, max: 30, unit: 'days', maxMessage: 'Enter 30 or fewer.', required: 'Enter 1 to 30.', hint: 'The deadline given to a customer for equipment that came back missing.' }),
    notificationTime: selectField({ name: 'notificationTime', label: 'Show reminders at', value: preferences.notificationTime, options: times.map((time) => ({ value: time, label: formatTime(time) })) }),
    notificationsEnabled: checkField({ name: 'notificationsEnabled', label: 'Show a Windows notification', checked: preferences.notificationsEnabled, hint: 'Notifications show only while this app is open. Missed reminders are shown on the Dashboard when the app starts.' }),
  };
  return sectionForm(ctx, {
    title: 'Reminders', fields,
    layout: h('div', { class: 'stack' }, fields.reminderDaysBefore.el, fields.missingDeadlineDays.el, fields.notificationTime.el, fields.notificationsEnabled.el),
    submit: (values) => api.settings.updatePreferences(values),
    onSaved: async () => { await refreshSession(); await reload(); },
  });
}

export function buildStock(ctx, data, { reload }) {
  const fields = { lowStockAlerts: checkField({ name: 'lowStockAlerts', label: 'Warn about low stock', checked: data.preferences.lowStockAlerts, hint: 'The limit is set on each rental item.' }) };
  return sectionForm(ctx, {
    title: 'Stock', fields, layout: fields.lowStockAlerts.el,
    submit: (values) => api.settings.updatePreferences(values),
    onSaved: async () => { await refreshSession(); await reload(); },
  });
}

/** Information only. Nothing to save. */
export function buildPrinting() {
  return {
    el: h('div', { class: 'settings-form' },
      banner({ tone: 'info', title: 'Invoices print on A4 paper.', text: 'Set the office printer to A4 paper in the Windows printer settings.' }),
      h('p', null, 'Choose the printer in the Windows print window each time you print. This program cannot choose the printer for you.'),
      h('p', { class: 'form-note' }, 'To keep a copy without printing, use Save as PDF on the invoice.')),
  };
}
