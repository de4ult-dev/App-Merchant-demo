import type { Lang } from "../i18n";

/** Western digits with thousands separators, as the design system asks: 24,850 */
export function money(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  return Math.round(n).toLocaleString("en-US");
}

/**
 * A price in the width of a list row: 29,100 becomes 29.1k and 40,700 becomes 40.7k, which is
 * what buys the room for the phone's whole name beside it. Under a thousand nothing is shortened,
 * and a round thousand keeps no decimal point: 29,000 is 29k, not 29.0k.
 */
export function moneyK(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  const value = Math.round(n);
  if (Math.abs(value) < 1000) return value.toLocaleString("en-US");
  const short = Math.round(value / 100) / 10;
  return `${Number.isInteger(short) ? short.toFixed(0) : short.toFixed(1)}k`;
}

/** The catalog stores some models with the brand already in the name: never repeat it. */
export function modelName(brand?: string | null, model?: string | null) {
  const b = (brand ?? "").trim();
  const m = (model ?? "").trim();
  if (!b) return m;
  if (!m) return b;
  return m.toLowerCase().startsWith(b.toLowerCase()) ? m : `${b} ${m}`;
}

export function signed(n: number) {
  if (n > 0) return `+${money(n)}`;
  if (n < 0) return `−${money(Math.abs(n))}`;
  return "0";
}

export function clock(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function isToday(iso: string) {
  const d = new Date(iso);
  const n = new Date();
  return d.toDateString() === n.toDateString();
}
export function isYesterday(iso: string) {
  const d = new Date(iso);
  const y = new Date(Date.now() - 86400000);
  return d.toDateString() === y.toDateString();
}

/** "+201012345678" → "0101 234 5678" for display; always left-to-right. */
export function prettyMobile(m: string) {
  const local = m.replace(/^\+20/, "0");
  return local.replace(/^(\d{4})(\d{3})(\d+)$/, "$1 $2 $3");
}

export const currency = (lang: Lang) => (lang === "ar" ? "ج.م" : "EGP");

/** Keeps a Latin/number run like "128 / 256 GB" in its own order inside Arabic text (LRI … PDI). */
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** "10 د" / "10 min", "2 س" / "2 h", then yesterday, then the date. */
export function ago(iso: string, lang: Lang) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return lang === "ar" ? `${mins} د` : `${mins} min`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24 && isToday(iso)) return lang === "ar" ? `${hrs} س` : `${hrs} h`;
  if (isYesterday(iso)) return lang === "ar" ? "امبارح" : "Yesterday";
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/**
 * Spec text comes from the catalogue in Arabic («6.67 بوصة AMOLED 120Hz», «108 + 8 + 2 ميجا»).
 * An English screen says the same value with the unit in Latin; the numbers are left alone.
 * Arabic keeps the catalogue's own wording, which is what the frame draws.
 */
const SPEC_UNITS: [RegExp, string][] = [
  [/ميجابكسل|ميجا بكسل/g, "MP"],
  [/ميجا/g, "MP"],
  [/جيجابايت/g, "GB"],
  [/جيجا/g, "GB"],
  [/تيرابايت/g, "TB"],
  [/مللي أمبير|ملي أمبير/g, "mAh"],
  [/\s*بوصة/g, '"'],
];

export function specValue(value: string | null | undefined, lang: Lang): string | null {
  if (!value) return null;
  if (lang === "ar") return value;
  return SPEC_UNITS.reduce((out, [re, to]) => out.replace(re, to), value).replace(/\s+/g, " ").trim();
}
