import { AppError, invalidState, notFound, validationError } from '../domain/errors.js';
import { createSettingsRepository } from '../repositories/settings.repo.js';
import {
  createRecoveryCode, hashPassword, MIN_PASSWORD_LENGTH, normalizeRecoveryCode, verifyPassword,
} from '../security/passwords.js';

const MAX_ATTEMPTS = 5;
const LOCK_MS = 60_000;

/**
 * Who is using the program (PC-15). By default staff pick a name, which labels records
 * and does not prove identity. Sign-in with passwords is optional. When it is on, the
 * registry refuses every business call until someone has signed in.
 */
export function createOperatorService(context, services) {
  const repository = createSettingsRepository(context);
  let current = null;
  let failures = 0;
  let lockedUntil = 0;

  const signInRequired = () => services.settings.section('security').signInRequired;

  function requireOperator(id) {
    const operator = repository.findOperator(id);
    if (!operator) throw notFound('This person');
    return operator;
  }

  function setCurrent(operator) {
    current = operator ? { id: operator.id, name: operator.name } : null;
    context.setOperator(current?.name ?? null);
    return current;
  }

  function checkName(name, exceptId = 0) {
    const existing = repository.findOperatorByName(name);
    if (existing && existing.id !== exceptId) {
      throw validationError(`${name} is already in the list. Add an initial so records can be told apart.`, { name: 'Already used' });
    }
  }

  /** Slows down guessing. The program is on a shared computer, so the limit is in memory. */
  function guarded(check) {
    const now = context.now().getTime();
    if (now < lockedUntil) {
      throw new AppError('TOO_MANY_ATTEMPTS', 'Too many wrong passwords. Wait one minute and try again.');
    }
    if (check()) {
      failures = 0;
      return true;
    }
    failures += 1;
    if (failures >= MAX_ATTEMPTS) {
      failures = 0;
      lockedUntil = now + LOCK_MS;
    }
    return false;
  }

  const service = {
    list: () => repository.operators().map((operator) => ({
      ...operator, active: operator.active === 1, hasPassword: operator.hasPassword === 1,
    })),

    current: () => current,
    signInRequired,
    isSignedIn: () => current !== null,

    select({ operatorId }) {
      if (signInRequired()) throw new AppError('SIGN_IN_REQUIRED', 'Enter your password to continue.');
      const operator = requireOperator(operatorId);
      if (operator.active !== 1) throw invalidState(`${operator.name} is no longer active. Choose another name.`);
      return setCurrent(operator);
    },

    signIn({ operatorId, password }) {
      const operator = requireOperator(operatorId);
      const ok = guarded(() => operator.active === 1 && verifyPassword(password, operator.passwordHash));
      if (!ok) throw new AppError('WRONG_PASSWORD', 'That password is not right. Try again.', { fields: { password: 'Not right' } });
      return setCurrent(operator);
    },

    signOut() {
      setCurrent(null);
      return null;
    },

    create({ name }) {
      return context.write(() => {
        context.requireOperator();
        checkName(name);
        const id = repository.insertOperator({ name });
        context.audit({ action: 'operator.created', entityType: 'operator', entityId: id, entityRef: name, summary: `Added ${name}` });
        return service.list();
      });
    },

    update({ id, name, active }) {
      return context.write(() => {
        context.requireOperator();
        const before = requireOperator(id);
        checkName(name, id);
        if (!active) {
          if (current?.id === id) throw invalidState('You cannot remove the person who is using the program now.');
          if (signInRequired() && !service.list().some((other) => other.id !== id && other.active && other.hasPassword)) {
            throw invalidState('At least one person with a password must stay active.');
          }
        }
        repository.updateOperator({ id, name, active });
        if (current?.id === id) setCurrent({ id, name });
        context.audit({
          action: 'operator.updated', entityType: 'operator', entityId: id, entityRef: name, summary: `Changed ${name}`,
          before: { name: before.name, active: before.active === 1 }, after: { name, active },
        });
        return service.list();
      });
    },

    /** With sign-in on, changing a password needs the password of the person signed in. */
    setPassword({ id, password, currentPassword = '' }) {
      return context.write(() => {
        context.requireOperator();
        const operator = requireOperator(id);
        if (signInRequired()) {
          const actor = requireOperator(current.id);
          if (!guarded(() => verifyPassword(currentPassword, actor.passwordHash))) {
            throw new AppError('WRONG_PASSWORD', 'Your own password is not right. Nothing was changed.',
              { fields: { currentPassword: 'Not right' } });
          }
        }
        if (password.length < MIN_PASSWORD_LENGTH) {
          throw validationError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`, { password: 'Too short' });
        }
        repository.setPassword(id, hashPassword(password));
        context.audit({
          action: 'operator.password_changed', entityType: 'operator', entityId: id, entityRef: operator.name,
          summary: `Changed the password of ${operator.name}`,
        });
        return service.list();
      });
    },

    /** Returns the recovery code once. Only its hash is stored. */
    enableSignIn() {
      return context.write(() => {
        context.requireOperator();
        if (!current) throw invalidState('Choose who is using the program first.');
        // A second recovery code would quietly replace the one written down. Switch off first.
        if (services.settings.section('security').signInRequired) throw invalidState('Sign-in with passwords is already on.');
        const missing = service.list().filter((operator) => operator.active && !operator.hasPassword);
        if (missing.length > 0) {
          throw invalidState(`Set a password for ${missing.map((operator) => operator.name).join(', ')} first.`);
        }
        const recoveryCode = createRecoveryCode();
        services.settings.update('security',
          { signInRequired: true, recoveryHash: hashPassword(normalizeRecoveryCode(recoveryCode)) },
          { summary: 'Switched on sign-in with passwords' });
        return { recoveryCode };
      });
    },

    disableSignIn({ password }) {
      const actor = requireOperator(current?.id ?? 0);
      if (!guarded(() => verifyPassword(password, actor.passwordHash))) {
        throw new AppError('WRONG_PASSWORD', 'That password is not right. Sign-in is still on.', { fields: { password: 'Not right' } });
      }
      services.settings.update('security', { signInRequired: false, recoveryHash: null },
        { summary: 'Switched off sign-in with passwords' });
      return null;
    },

    /** For a forgotten password: the code replaces the password of one person. */
    recover({ operatorId, recoveryCode, password }) {
      const { recoveryHash } = services.settings.section('security');
      const operator = requireOperator(operatorId);
      if (!guarded(() => verifyPassword(normalizeRecoveryCode(recoveryCode), recoveryHash))) {
        throw new AppError('WRONG_PASSWORD', 'That recovery code is not right.', { fields: { recoveryCode: 'Not right' } });
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        throw validationError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`, { password: 'Too short' });
      }
      return context.write(() => {
        repository.setPassword(operatorId, hashPassword(password));
        repository.updateOperator({ id: operatorId, name: operator.name, active: true });
        setCurrent(operator);
        context.audit({
          action: 'operator.password_recovered', entityType: 'operator', entityId: operatorId, entityRef: operator.name,
          summary: `Set a new password for ${operator.name} with the recovery code`,
        });
        return current;
      });
    },
  };
  return service;
}
