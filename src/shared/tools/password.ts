import {
  defaultRandomBytesFiller,
  getUnbiasedRandomInt,
  type RandomBytesFiller,
} from '../random.js';

export interface PasswordOptions {
  length: number;
  useUpper: boolean;
  useLower: boolean;
  useNumbers: boolean;
  useSymbols: boolean;
  excludeAmbiguous: boolean;
  symbols: string;
}

export interface PasswordDeps {
  randomBytes?: RandomBytesFiller;
}

export type PasswordStrengthLevel = 'weak' | 'fair' | 'strong' | 'veryStrong';

export interface PasswordStrengthInfo {
  bits: number;
  level: PasswordStrengthLevel;
  percent: number;
}

export interface GeneratedPassword {
  value: string;
  poolSize: number;
  strength: PasswordStrengthInfo;
}

export interface GeneratedPasswordBatch {
  passwords: string[];
  poolSize: number;
  strength: PasswordStrengthInfo;
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const NUMBERS = '0123456789';
const AMBIGUOUS_RE = /[0O1lI]/g;

function dedupeCodePoints(str: string): string[] {
  return Array.from(new Set(Array.from(str)));
}

function sanitizePool(chars: string, excludeAmbiguous: boolean): string[] {
  const filtered = excludeAmbiguous ? chars.replace(AMBIGUOUS_RE, '') : chars;
  return dedupeCodePoints(filtered);
}

export function evaluatePasswordStrength(length: number, poolSize: number): PasswordStrengthInfo {
  const safeLen = Math.max(1, Math.min(4096, Math.trunc(length) || 1));
  if (!Number.isFinite(poolSize) || poolSize <= 1) {
    return { bits: 0, level: 'weak', percent: 0 };
  }
  const bits = Math.round(safeLen * Math.log2(poolSize));

  let level: PasswordStrengthLevel;
  if (bits >= 90) {
    level = 'veryStrong';
  } else if (bits >= 65) {
    level = 'strong';
  } else if (bits >= 45) {
    level = 'fair';
  } else {
    level = 'weak';
  }

  const percent = Math.max(12, Math.min(100, Math.round((bits / 128) * 100)));
  return { bits, level, percent };
}

function buildPools(options: PasswordOptions): { pools: string[][]; combined: string[] } {
  const pools: string[][] = [];

  if (options.useUpper) {
    const p = sanitizePool(UPPER, options.excludeAmbiguous);
    if (p.length > 0) pools.push(p);
  }
  if (options.useLower) {
    const p = sanitizePool(LOWER, options.excludeAmbiguous);
    if (p.length > 0) pools.push(p);
  }
  if (options.useNumbers) {
    const p = sanitizePool(NUMBERS, options.excludeAmbiguous);
    if (p.length > 0) pools.push(p);
  }
  if (options.useSymbols) {
    const p = sanitizePool(options.symbols, options.excludeAmbiguous);
    if (p.length > 0) pools.push(p);
  }

  if (pools.length === 0) {
    pools.push(sanitizePool(LOWER, options.excludeAmbiguous));
  }

  const combined = Array.from(new Set(pools.flat()));
  return { pools, combined };
}

export function generatePassword(options: PasswordOptions, deps?: PasswordDeps): GeneratedPassword {
  const fill = deps?.randomBytes ?? defaultRandomBytesFiller;
  const safeLen = Math.min(4096, Math.max(1, Math.trunc(options.length) || 1));
  const { pools, combined } = buildPools(options);
  const chars: string[] = [];

  if (safeLen >= pools.length && pools.length > 1) {
    for (const pool of pools) {
      chars.push(pool[getUnbiasedRandomInt(pool.length, fill)]!);
    }
  }

  while (chars.length < safeLen) {
    chars.push(combined[getUnbiasedRandomInt(combined.length, fill)]!);
  }

  // CSPRNG Fisher-Yates shuffle when guaranteed class characters were prepended
  if (chars.length > 1 && safeLen >= pools.length && pools.length > 1) {
    for (let i = chars.length - 1; i > 0; i--) {
      const j = getUnbiasedRandomInt(i + 1, fill);
      const tmp = chars[i]!;
      chars[i] = chars[j]!;
      chars[j] = tmp;
    }
  }

  return {
    value: chars.join(''),
    poolSize: combined.length,
    strength: evaluatePasswordStrength(safeLen, combined.length),
  };
}

export function generatePasswordBatch(
  options: PasswordOptions,
  count: number,
  deps?: PasswordDeps
): GeneratedPasswordBatch {
  const safeCount = Math.min(20, Math.max(1, Math.trunc(count) || 1));
  const passwords: string[] = [];
  let poolSize = 26;
  let strength = evaluatePasswordStrength(options.length, poolSize);

  for (let i = 0; i < safeCount; i++) {
    const item = generatePassword(options, deps);
    passwords.push(item.value);
    poolSize = item.poolSize;
    strength = item.strength;
  }

  return { passwords, poolSize, strength };
}
