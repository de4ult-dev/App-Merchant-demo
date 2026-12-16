import { createHash, randomInt } from 'node:crypto';

export const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

/** Six digits, cryptographically random. Used by the real SMS sender path. */
export const randomOtpCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');
