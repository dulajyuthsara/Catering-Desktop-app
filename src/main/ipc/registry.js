import { randomBytes } from 'node:crypto';
import { AppError } from '../domain/errors.js';

const CHANNEL = /^[a-zA-Z]+:[a-zA-Z]+$/;

/**
 * Every operation the interface may ask for, in one place. No handler can skip payload
 * validation, the sign-in check or error mapping, because only this module calls them.
 * The Electron adapter in app/ipc-bridge.js adds the sender check.
 */
export function createRegistry({ logger, isBlocked = () => false }) {
  const methods = new Map();

  return {
    /**
     * @param {string} channel `module:action`
     * @param {import('zod').ZodType} schema strict schema for the payload
     * @param {(input: any) => any} run calls exactly one service method
     * @param {{open?: boolean}} [options] `open` methods work before setup and sign-in
     */
    define(channel, schema, run, { open = false } = {}) {
      if (!CHANNEL.test(channel)) throw new Error(`Bad channel name: ${channel}`);
      if (methods.has(channel)) throw new Error(`Channel defined twice: ${channel}`);
      methods.set(channel, { schema, run, open });
    },

    channels: () => [...methods.keys()].sort(),

    /** Always resolves to `{ ok: true, data }` or `{ ok: false, error }`. */
    async call(channel, payload) {
      const method = methods.get(channel);
      try {
        if (!method) throw new AppError('UNKNOWN_METHOD', 'The program asked for something that does not exist.');
        if (!method.open && isBlocked()) throw new AppError('SIGN_IN_REQUIRED', 'Sign in to continue.');
        const parsed = method.schema.safeParse(payload);
        if (!parsed.success) throw invalidPayload(parsed.error);
        return { ok: true, data: (await method.run(parsed.data)) ?? null };
      } catch (error) {
        return { ok: false, error: describe(error, channel, logger) };
      }
    },
  };
}

function invalidPayload(zodError) {
  const fields = {};
  for (const issue of zodError.issues) {
    const path = issue.path.join('.') || 'form';
    fields[path] ??= issue.code === 'unrecognized_keys' ? 'Unexpected information' : issue.message;
  }
  return new AppError('VALIDATION', 'Some details need attention. Nothing was saved.', { fields });
}

function describe(error, channel, logger) {
  if (error instanceof AppError) {
    return { code: error.code, message: error.message, details: error.details ?? null };
  }
  // A defect. Staff get a reference, and the log gets the technical text.
  const reference = randomBytes(3).toString('hex').toUpperCase();
  logger.error('Unexpected error', { channel, reference, code: error?.code, stack: error?.stack ?? String(error) });
  return {
    code: 'UNEXPECTED',
    message: `Something went wrong and the change was not saved. If it happens again, give TriVista Labs the reference ${reference}.`,
    details: { reference },
  };
}
