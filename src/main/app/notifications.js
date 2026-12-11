import { toBusinessTime } from '../../shared/dates.js';
import { isBlocked } from '../ipc/index.js';

const TICK_MS = 60_000;
const CHECK_MS = 15 * 60_000;
/** Windows hides toasts that arrive together, so a longer list becomes one message. */
const MAX_SEPARATE = 3;

/**
 * Windows reminders for returns and other things that are due (Q12, PC-13), and the change of
 * the business date. Looks every minute, so waking from sleep and midnight need no exact timer.
 *
 * `show` displays one notification and returns false when Windows does not support them.
 */
export function createNotifier({ runtime, show, send, logger, clock = () => new Date() }) {
  let timer = null;
  let today = null;
  let wasReady = false;
  let checkedAt = 0;

  function check({ context, services }) {
    const { notificationsEnabled, notificationTime } = services.settings.section('preferences');
    if (!notificationsEnabled || toBusinessTime(clock()) < notificationTime) return;
    const seen = context.sql('SELECT 1 FROM notification_log WHERE key = ?');
    const fresh = (services.alerts?.due?.() ?? []).filter(({ key }) => !seen.get(key));
    if (fresh.length === 0) return;
    const messages = fresh.length > MAX_SEPARATE ? [summary(fresh)] : fresh;
    // Stored after showing. A repeated reminder is a nuisance, a lost one is a missed collection.
    if (messages.map(({ title, body, route }) => show({ title, body, route })).includes(false)) return;
    context.write(() => {
      for (const { key } of fresh) {
        context.sql('INSERT INTO notification_log (key, created_at) VALUES (?, ?) ON CONFLICT (key) DO NOTHING')
          .run(key, context.timestamp());
      }
    });
  }

  function tick() {
    const { context, services } = runtime;
    if (!services) return;
    if (today !== context.today()) {
      const started = today === null;
      today = context.today();
      checkedAt = 0;
      if (!started) send('day-changed', { today });
    }
    const ready = !isBlocked(services);
    const now = clock().getTime();
    // A clock that was set back must not silence reminders until it catches up.
    const isDue = !wasReady || now - checkedAt >= CHECK_MS || now < checkedAt;
    wasReady = ready;
    if (!ready || !isDue) return;
    checkedAt = now;
    check({ context, services });
  }

  const notifier = {
    /** Never throws: reminders are a help, and the same list is on the dashboard. */
    tick() {
      try {
        tick();
      } catch (error) {
        logger.error('Reminders could not be checked', { code: error.code, stack: error.stack });
      }
    },
    start() {
      timer ??= setInterval(notifier.tick, TICK_MS);
      notifier.tick();
    },
    /** After sleep the clock may have moved by days. */
    resume() {
      checkedAt = 0;
      notifier.tick();
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
  };
  return notifier;
}

const summary = (alerts) => ({
  title: `${alerts.length} reminders`,
  body: alerts.slice(0, 2).map(({ title }) => title).join('\n') + `\nand ${alerts.length - 2} more`,
  route: 'dashboard',
});
