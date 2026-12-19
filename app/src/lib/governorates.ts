/** Egypt's 27 governorates. Stored in Arabic (as the backend seed does), shown in the app language. */
export const GOVERNORATES: { ar: string; en: string }[] = [
  { ar: "القاهرة", en: "Cairo" }, { ar: "الجيزة", en: "Giza" }, { ar: "الإسكندرية", en: "Alexandria" },
  { ar: "القليوبية", en: "Qalyubia" }, { ar: "الشرقية", en: "Sharqia" }, { ar: "الدقهلية", en: "Dakahlia" },
  { ar: "الغربية", en: "Gharbia" }, { ar: "المنوفية", en: "Monufia" }, { ar: "البحيرة", en: "Beheira" },
  { ar: "كفر الشيخ", en: "Kafr El Sheikh" }, { ar: "دمياط", en: "Damietta" }, { ar: "بورسعيد", en: "Port Said" },
  { ar: "الإسماعيلية", en: "Ismailia" }, { ar: "السويس", en: "Suez" }, { ar: "الفيوم", en: "Faiyum" },
  { ar: "بني سويف", en: "Beni Suef" }, { ar: "المنيا", en: "Minya" }, { ar: "أسيوط", en: "Asyut" },
  { ar: "سوهاج", en: "Sohag" }, { ar: "قنا", en: "Qena" }, { ar: "الأقصر", en: "Luxor" },
  { ar: "أسوان", en: "Aswan" }, { ar: "البحر الأحمر", en: "Red Sea" }, { ar: "الوادي الجديد", en: "New Valley" },
  { ar: "مطروح", en: "Matrouh" }, { ar: "شمال سيناء", en: "North Sinai" }, { ar: "جنوب سيناء", en: "South Sinai" },
];

/** "مدينة نصر، القاهرة" / "Nasr City, Cairo" from the stored area and governorate. */
export function placeLabel(area: string | null | undefined, governorate: string | null | undefined, lang: "ar" | "en") {
  const g = governorate ? (lang === "en" ? GOVERNORATES.find((x) => x.ar === governorate)?.en ?? governorate : governorate) : null;
  return [area, g].filter(Boolean).join(lang === "ar" ? "، " : ", ");
}
