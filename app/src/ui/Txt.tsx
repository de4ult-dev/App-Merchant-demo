import { Text, TextProps, TextStyle } from "react-native";

import { colors } from "../theme";
import { fontFamily, NumberVariant, typeStyle, TypeVariant, Weight } from "../theme/type";
import { useLang } from "../state/settings";

type ColorName = keyof typeof colors;

export interface TxtProps extends TextProps {
  v?: TypeVariant | NumberVariant;
  color?: ColorName;
  weight?: Weight;
  /** start/end follow the language; center is center. */
  align?: "start" | "center" | "end";
  /** Numbers, models and codes keep left-to-right order inside Arabic. */
  ltr?: boolean;
}

/**
 * All text in the app goes through this: it picks the Arabic or English scale, the right
 * Readex Pro file for the weight, and the alignment for the current language.
 * Arabic rules from the design system: no letter-spacing, no italics, 13px minimum.
 */
export function Txt({ v = "body", color = "ink", weight, align = "start", ltr, style, ...rest }: TxtProps) {
  const lang = useLang();
  const t = typeStyle(v, lang);
  const w = weight ?? t.weight;
  const rtl = lang === "ar";
  const textAlign: TextStyle["textAlign"] =
    align === "center" ? "center" : (align === "start") === rtl ? "right" : "left";
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: fontFamily[w],
          fontSize: t.fontSize,
          lineHeight: t.lineHeight,
          color: colors[color],
          textAlign,
          writingDirection: ltr ? "ltr" : rtl ? "rtl" : "ltr",
          fontVariant: v.startsWith("price") || v === "stat" ? ["tabular-nums"] : undefined,
        },
        style,
      ]}
    />
  );
}
