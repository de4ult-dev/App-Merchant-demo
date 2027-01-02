/** Catalog colours are stored in Arabic; this gives each a swatch and an English name. */
const TABLE: Record<string, { hex: string; en: string }> = {
  "أسود": { hex: "#23252b", en: "Black" },
  "أبيض": { hex: "#eceef1", en: "White" },
  "أزرق": { hex: "#3d6fb6", en: "Blue" },
  "أزرق فاتح": { hex: "#9cc3e6", en: "Light blue" },
  "أخضر": { hex: "#5f8f7a", en: "Green" },
  "بنفسجي": { hex: "#8a76b8", en: "Purple" },
  "ذهبي": { hex: "#c9a96a", en: "Gold" },
  "رمادي": { hex: "#8d9299", en: "Grey" },
  "وردي": { hex: "#e7b6c4", en: "Pink" },
  "تيتانيوم": { hex: "#a8a29a", en: "Titanium" },
  "برتقالي": { hex: "#d9773a", en: "Orange" },
  "كحلي": { hex: "#1f2c4f", en: "Navy" },
  "فضي": { hex: "#c4c8cf", en: "Silver" },
};

export function colourHex(name: string | null | undefined) {
  return (name && TABLE[name]?.hex) || "#8d9299";
}
export function colourName(name: string | null | undefined, lang: "ar" | "en") {
  if (!name) return "";
  return lang === "ar" ? name : TABLE[name]?.en ?? name;
}
