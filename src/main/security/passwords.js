import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { MIN_PASSWORD_LENGTH } from '../../shared/constants.js';

/** Memory-hard hashing with a salt for each password. About 60 ms on an office computer. */
const COST = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

export { MIN_PASSWORD_LENGTH };

export function hashPassword(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password.normalize('NFC'), salt, KEY_LENGTH, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export function verifyPassword(password, stored) {
  if (!stored) return false;
  const [scheme, N, r, p, salt, key] = stored.split('$');
  if (scheme !== 'scrypt') return false;
  const expected = Buffer.from(key, 'base64');
  const actual = scryptSync(password.normalize('NFC'), Buffer.from(salt, 'base64'), expected.length, {
    N: Number(N), r: Number(r), p: Number(p), maxmem: COST.maxmem,
  });
  return timingSafeEqual(actual, expected);
}

/** Shown once when sign-in is switched on, for the day everyone forgets a password. */
export function createRecoveryCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  const limit = 256 - (256 % alphabet.length);
  let code = '';
  while (code.length < 16) {
    for (const byte of randomBytes(32)) {
      if (byte < limit && code.length < 16) code += alphabet[byte % alphabet.length];
    }
  }
  return code.match(/.{4}/g).join('-');
}

export const normalizeRecoveryCode = (code) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
