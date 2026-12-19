import tokens from "./tokens.json";

export type TypeVariant = "hero" | "display" | "title-lg" | "title" | "body-lg" | "body" | "body-sm" | "label" | "caption";
export type NumberVariant = "price-lg" | "stat" | "price" | "price-row" | "price-sm";
export type Weight = 400 | 500 | 600 | 700;

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  weight: Weight;
}

const table: Record<string, TypeStyle> = {};
for (const group of tokens.type.groups) {
  for (const s of group.styles) {
    table[s.name] = {
      fontSize: Number(s.fontSize.replace("px", "")),
      lineHeight: Number(s.lineHeight.replace("px", "")),
      weight: s.fontWeight as Weight,
    };
  }
}

/** Arabic and English have separate scales: same role, different size (see the design system). */
export function typeStyle(variant: TypeVariant | NumberVariant, lang: "ar" | "en"): TypeStyle {
  return table[variant] ?? table[`${lang}-${variant}`];
}

/** React Native needs one font family per weight; these names match the loaded font files. */
export const fontFamily: Record<Weight, string> = {
  400: "ReadexPro_400Regular",
  500: "ReadexPro_500Medium",
  600: "ReadexPro_600SemiBold",
  700: "ReadexPro_700Bold",
};
