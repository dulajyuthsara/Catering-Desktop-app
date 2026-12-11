/**
 * Calls to the main process. `api.items.list(input)` returns the data, or throws an ApiError
 * that carries what the form needs: a message for staff, a code, and messages per field.
 * Use `api.raw` when a refusal is an expected answer rather than a failure.
 */

export class ApiError extends Error {
  constructor({ code = 'UNEXPECTED', message = 'Something went wrong.', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    /** Messages by field name, already written for staff. */
    this.fields = details && typeof details === 'object' && details.fields ? { ...details.fields } : {};
  }

  get isStale() { return this.code === 'STALE_VERSION'; }
  get isValidation() { return this.code === 'VALIDATION'; }
  /** True for a refusal that left the data untouched (every refusal does: S-03). */
  get nothingSaved() { return true; }
}

const BRIDGE_MISSING = {
  code: 'NO_BRIDGE',
  message: 'The program could not reach its data service. Close the program and open it again.',
};

/** Resolves to `{ ok, data }` or `{ ok:false, error }`. Never throws. */
async function raw(module, action, input) {
  const method = globalThis.window?.api?.[module]?.[action];
  if (typeof method !== 'function') return { ok: false, error: { ...BRIDGE_MISSING, details: { missing: `${module}.${action}` } } };
  try {
    return await method(input);
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'UNEXPECTED',
        message: 'Something went wrong and the change was not saved. Try again. If it keeps failing, close the program, open it again and tell TriVista Labs.',
        details: { technical: String(error?.message ?? error) },
      },
    };
  }
}

async function call(module, action, input) {
  const result = await raw(module, action, input);
  if (!result?.ok) throw new ApiError(result?.error ?? {});
  return result.data;
}

/** api.items.list(...), api.itemCategories.create(...): any module and action the bridge offers. */
export const api = new Proxy({ raw }, {
  get(target, module) {
    if (module in target) return target[module];
    if (typeof module !== 'string') return undefined;
    return new Proxy({}, { get: (_, action) => (input) => call(module, action, input) });
  },
});

/** A fresh id for one attempt to create or post something (ADR 0009). */
export function newRequestId() {
  return globalThis.crypto.randomUUID();
}

/** Listens for events from the main process. Returns the function that stops listening. */
export function onEvent(name, handler) {
  const stop = globalThis.window?.api?.events?.on?.(name, handler);
  return typeof stop === 'function' ? stop : () => {};
}

/** Plain-language text for any thrown value, for banners and error states. */
export function messageOf(error) {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

/** The technical text for "Show details", never for the main message. */
export function detailsOf(error) {
  if (!(error instanceof ApiError)) return String(error?.message ?? error);
  const parts = [error.code];
  if (error.details?.reference) parts.push(`Reference ${error.details.reference}`);
  if (error.details?.technical) parts.push(error.details.technical);
  return parts.join(' | ');
}
