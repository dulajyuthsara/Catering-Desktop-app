import { backupToken as token, nothing, strict, z } from './fields.js';
import { createRegistry } from './registry.js';

/**
 * The only operations that exist while the records cannot be opened (S-07). All are open,
 * because there is no database to check a sign-in against. Replacing records needs the typed
 * word, so a stray click cannot do it.
 */
export function buildRecoveryRegistry({ recovery, logger }) {
  const registry = createRegistry({ logger });
  const define = (channel, schema, run) => registry.define(channel, schema, run, { open: true });
  define('app:bootstrap', nothing, () => recovery.bootstrap());
  define('recovery:backups', nothing, () => recovery.backups());
  define('recovery:chooseFile', nothing, () => recovery.chooseFile());
  define('recovery:inspect', strict({ token }), (input) => recovery.inspect(input));
  define('recovery:restore', strict({ token, confirmation: z.literal('RESTORE', 'Type RESTORE to continue') }),
    (input) => recovery.restore(input));
  define('recovery:retry', nothing, () => recovery.retry());
  define('recovery:openDataFolder', nothing, () => recovery.openDataFolder());
  define('recovery:startEmpty', strict({ confirmation: z.literal('START EMPTY', 'Type START EMPTY to continue') }),
    () => recovery.startEmpty());
  define('recovery:quit', nothing, () => recovery.quit());
  return registry;
}
