import * as Crypto from "expo-crypto";

/**
 * The same pepper the backend hashes with (backend/src/common/mobile-hash.ts). It is not a
 * secret - it ships in the app - it just keeps a leaked hash list from being reversed with a
 * ready-made table of Egyptian numbers. EXPO_PUBLIC_CONTACTS_PEPPER overrides it per build.
 */
const PEPPER = process.env.EXPO_PUBLIC_CONTACTS_PEPPER ?? "souq-mobile-contacts-v1";

/**
 * The same rules as the backend's normalizeMobile, so a contact saved as 01012345678 and an
 * account registered as +201012345678 land on the same string - and therefore the same hash.
 */
export function normalizeMobile(raw: string): string | null {
  const digits = latinDigits(String(raw ?? "")).replace(/[^\d]/g, "");
  if (!digits) return null;
  let normalized: string;
  if (digits.startsWith("00")) normalized = `+${digits.slice(2)}`;
  else if (digits.startsWith("20") && digits.length >= 11) normalized = `+${digits}`;
  else if (digits.startsWith("0") && digits.length === 11) normalized = `+20${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith("1")) normalized = `+20${digits}`;
  else normalized = `+${digits}`;
  const length = normalized.replace(/\D/g, "").length;
  if (length < 8 || length > 15) return null;
  return normalized;
}

/** ٠١٠ and ۰۱۰ are 010: an Arabic phone may save a number either way. */
const latinDigits = (text: string) =>
  text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** SHA-256 of the normalised number, or null when the contact entry is not a number. */
export async function hashMobile(raw: string): Promise<string | null> {
  const normalized = normalizeMobile(raw);
  if (!normalized) return null;
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${PEPPER}:${normalized}`);
}
