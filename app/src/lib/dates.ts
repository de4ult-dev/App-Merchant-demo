/** "مارس 2026" / "Mar 2026", with Latin digits in Arabic too, as the design shows them. */
export function monthYear(iso: string | null | undefined, lang: "ar" | "en") {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { month: lang === "ar" ? "long" : "short", year: "numeric" });
  } catch {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getFullYear()}`;
  }
}

/** 23 → "11 PM" / "11 م", for the quiet-hours row. */
export function hourLabel(h: number, lang: "ar" | "en") {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const pm = h >= 12;
  return lang === "ar" ? `${h12} ${pm ? "م" : "ص"}` : `${h12} ${pm ? "PM" : "AM"}`;
}
