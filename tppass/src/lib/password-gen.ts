import { PasswordGeneratorOptions } from '../types';

const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghjkmnpqrstuvwxyz';
const NUMBERS = '23456789';
const SYMBOLS = '!@#$%^&*()_+-=[]{}|;:,.<>?';
const SIMILAR_CHARS = /[il1Lo0O]/g;

function getCharset(options: PasswordGeneratorOptions): string {
  let charset = '';

  if (options.uppercase) charset += UPPERCASE;
  if (options.lowercase) charset += LOWERCASE;
  if (options.numbers) charset += NUMBERS;
  if (options.symbols) charset += SYMBOLS;

  if (options.excludeSimilar) {
    charset = charset.replace(SIMILAR_CHARS, '');
  }

  if (!charset) {
    charset = UPPERCASE + LOWERCASE + NUMBERS;
  }

  return charset;
}

export function generatePassword(options: PasswordGeneratorOptions): string {
  const charset = getCharset(options);
  const array = new Uint32Array(options.length);
  crypto.getRandomValues(array);

  let password = '';
  for (let i = 0; i < options.length; i++) {
    password += charset[array[i] % charset.length];
  }

  if (options.uppercase) {
    password = ensureCharType(password, UPPERCASE, options);
  }
  if (options.lowercase) {
    password = ensureCharType(password, LOWERCASE, options);
  }
  if (options.numbers) {
    password = ensureCharType(password, NUMBERS, options);
  }
  if (options.symbols) {
    password = ensureCharType(password, SYMBOLS, options);
  }

  return password;
}

function ensureCharType(password: string, charset: string, options: PasswordGeneratorOptions): string {
  const effectiveCharset = options.excludeSimilar
    ? charset.replace(SIMILAR_CHARS, '')
    : charset;

  const hasType = [...password].some((c) => effectiveCharset.includes(c));
  if (!hasType) {
    const array = new Uint32Array(password.length);
    crypto.getRandomValues(array);
    const chars = [...password];
    const pos = array[0] % chars.length;
    chars[pos] = effectiveCharset[crypto.getRandomValues(new Uint32Array(1))[0] % effectiveCharset.length];
    return chars.join('');
  }
  return password;
}

export function checkPasswordStrength(password: string): { score: number; label: string } {
  let score = 0;

  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;

  if (/[A-Z]/.test(password)) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 2) return { score, label: '弱' };
  if (score <= 4) return { score, label: '中等' };
  if (score <= 6) return { score, label: '强' };
  return { score, label: '非常强' };
}
