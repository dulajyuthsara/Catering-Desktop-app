/**
 * An expected problem with a stable code and a message staff can act on.
 * Anything else that is thrown is a defect: the IPC wrapper logs it and shows a
 * reference number instead of the technical text.
 */
export class AppError extends Error {
  constructor(code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

export const notFound = (what) => new AppError('NOT_FOUND', `${what} could not be found. It may have been removed.`);

export const validationError = (message, fields = undefined) => new AppError(
  'VALIDATION', message, fields ? { fields } : undefined,
);

export const invalidState = (message, details) => new AppError('INVALID_STATE', message, details);

export const staleVersion = (what = 'This record') => new AppError(
  'STALE_VERSION',
  `${what} was changed after you opened it. Nothing was saved. Open it again to see the latest details.`,
);
