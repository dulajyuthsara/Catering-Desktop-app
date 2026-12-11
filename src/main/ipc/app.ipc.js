import { nothing, strict, z } from './fields.js';

/** The program itself: what to show first, closing with unsaved work, and version details. */
export function registerApp({ define }, { desktop }) {
  define('app:bootstrap', nothing, () => desktop.bootstrap(), { open: true });
  define('app:setUnsaved', strict({ unsaved: z.boolean() }), (input) => desktop.setUnsaved(input), { open: true });
  define('app:allowClose', nothing, () => desktop.allowClose(), { open: true });
  define('app:about', nothing, () => desktop.about());
  define('app:showSavedFile', nothing, () => desktop.showSavedFile());
  define('app:openBackupFolder', nothing, () => desktop.openBackupFolder());
}
