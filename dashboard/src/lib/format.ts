import dayjs from "dayjs";
import "dayjs/locale/ar";
import relativeTime from "dayjs/plugin/relativeTime";

import type { Lang } from "../i18n";

dayjs.extend(relativeTime);

/** +201012345678 → 01012345678, the way Egyptians write it. */
export function localMobile(m: string | null | undefined) {
  if (!m) return "";
  return m.replace(/^\+20/, "0");
}

/** 01012345678 → +201012345678 for the API (it accepts both, this keeps it explicit). */
export function intlMobile(digits: string) {
  return `+20${digits.replace(/^0/, "")}`;
}

/** Western digits in Arabic too, as across the product. */
export function when(iso: string | null | undefined, lang: Lang) {
  if (!iso) return "";
  const d = dayjs(iso).locale(lang);
  const fmt = lang === "ar" ? "D MMM YYYY، h:mm a" : "D MMM YYYY, h:mm a";
  return toLatin(d.format(fmt));
}

export function ago(iso: string | null | undefined, lang: Lang) {
  if (!iso) return "";
  return toLatin(dayjs(iso).locale(lang).fromNow());
}

export function toLatin(s: string) {
  return s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));
}

/** Left-to-right isolate, for numbers and Latin names inside Arabic text. */
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** Whole pounds with Latin digits and thousands separators. */
export const money = (n: number) => n.toLocaleString("en-US");
