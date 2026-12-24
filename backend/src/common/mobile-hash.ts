import { sha256 } from './utils/sha256';
import { normalizeMobile } from './mobile';

/**
 * The hash a phone sends for one contact, and the hash the server keeps for one account.
 * Both sides normalise first, so 01012345678, +201012345678 and 00201012345678 land on the
 * same value.
 *
 * The pepper is not a secret - it ships in the app - but it keeps a leaked hash list from
 * being reversed with a ready-made table of Egyptian mobile numbers. It is read from the
 * environment so a deployment can rotate it (which invalidates every stored hash).
 */
export const CONTACTS_PEPPER = process.env.CONTACTS_PEPPER ?? 'souq-mobile-contacts-v1';

/** Null when the number is not a phone number at all, so a junk contact is skipped, not fatal. */
export function mobileHashOf(mobile: string): string | null {
  try {
    return sha256(`${CONTACTS_PEPPER}:${normalizeMobile(mobile)}`);
  } catch {
    return null;
  }
}
