import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createNotifier } from '../../src/main/app/notifications.js';
import { at, createTestApp } from '../helpers/test-app.js';

/** The real database and settings, with a list of alerts in place of the later service. */
function createReminders(t, { alerts, supported = true, ...options }) {
  const app = createTestApp(t, options);
  let now = at('2026-12-01', '07:00');
  const shown = [];
  const sent = [];
  app.services.alerts = { due: () => alerts };
  const notifier = createNotifier({
    runtime: { get services() { return app.services; }, get context() { return app.context; } },
    show: (message) => { if (supported) shown.push(message); return supported; },
    send: (name, payload) => sent.push([name, payload]), logger: { error: (message, data) => assert.fail(`${message} ${data.stack}`) }, clock: () => now,
  });
  t.after(() => notifier.stop());
  return {
    app, notifier, shown, sent,
    moveTo(date, time) { now = at(date, time); app.travel(date, time); },
  };
}

const alert = (number, title = `40 plates due back (${number})`) => ({ key: `return:${number}:2026-12-01`, title, body: 'Due today', route: 'rentals/returns' });

describe('Windows reminders (Q12, PC-13)', () => {
  test('wait for the chosen time and appear once', (t) => {
    const reminders = createReminders(t, { alerts: [alert(1)] });
    reminders.moveTo('2026-12-01', '07:59');
    reminders.notifier.tick();
    assert.equal(reminders.shown.length, 0, 'before 08:00');
    reminders.moveTo('2026-12-01', '08:15');
    reminders.notifier.tick();
    assert.deepEqual(reminders.shown, [{ title: '40 plates due back (1)', body: 'Due today', route: 'rentals/returns' }]);
    reminders.notifier.resume();
    reminders.app.restart();
    reminders.app.services.alerts = { due: () => [alert(1)] };
    reminders.notifier.resume();
    assert.equal(reminders.shown.length, 1, 'not repeated after sleep or a restart');
  });

  test('a new alert is shown within 15 minutes', (t) => {
    const alerts = [alert(1)];
    const reminders = createReminders(t, { alerts });
    reminders.moveTo('2026-12-01', '09:00');
    reminders.notifier.tick();
    alerts.push(alert(2));
    reminders.moveTo('2026-12-01', '09:10');
    reminders.notifier.tick();
    assert.equal(reminders.shown.length, 1);
    reminders.moveTo('2026-12-01', '09:15');
    reminders.notifier.tick();
    assert.equal(reminders.shown.length, 2);
  });

  test('are silent when switched off, before setup, and before sign-in', async (t) => {
    const off = createReminders(t, { alerts: [alert(1)] });
    off.moveTo('2026-12-01', '09:00');
    await off.app.call('settings:updatePreferences', { notificationsEnabled: false });
    off.notifier.tick();
    assert.equal(off.shown.length, 0);

    const fresh = createReminders(t, { alerts: [alert(1)], setUp: false });
    fresh.moveTo('2026-12-01', '09:00');
    fresh.notifier.tick();
    assert.equal(fresh.shown.length, 0);

    const locked = createReminders(t, { alerts: [alert(1)] });
    locked.moveTo('2026-12-01', '09:00');
    for (const id of [1, 2]) await locked.app.call('operators:setPassword', { id, password: 'sample-password' });
    await locked.app.call('operators:enableSignIn');
    await locked.app.call('session:signOut');
    locked.notifier.tick();
    assert.equal(locked.shown.length, 0);
    await locked.app.call('session:signIn', { operatorId: 1, password: 'sample-password' });
    locked.notifier.tick();
    assert.equal(locked.shown.length, 1, 'shown soon after signing in');
  });

  test('a long list becomes one message', (t) => {
    const reminders = createReminders(t, { alerts: [1, 2, 3, 4, 5].map((number) => alert(number)) });
    reminders.moveTo('2026-12-01', '09:00');
    reminders.notifier.tick();
    assert.deepEqual(reminders.shown, [{ title: '5 reminders', body: '40 plates due back (1)\n40 plates due back (2)\nand 3 more', route: 'dashboard' }]);
    reminders.notifier.resume();
    assert.equal(reminders.shown.length, 1);
  });

  test('are kept for later when Windows cannot show them', (t) => {
    const reminders = createReminders(t, { alerts: [alert(1)], supported: false });
    reminders.moveTo('2026-12-01', '09:00');
    reminders.notifier.tick();
    assert.equal(reminders.app.db.prepare('SELECT COUNT(*) AS n FROM notification_log').get().n, 0);
  });

  test('a new business date is announced at midnight in Colombo (S-11)', (t) => {
    const reminders = createReminders(t, { alerts: [] });
    reminders.moveTo('2026-12-01', '23:59');
    reminders.notifier.tick();
    assert.deepEqual(reminders.sent, []);
    reminders.moveTo('2026-12-02', '00:00');
    reminders.notifier.tick();
    reminders.notifier.tick();
    assert.deepEqual(reminders.sent, [['day-changed', { today: '2026-12-02' }]]);
  });
});
