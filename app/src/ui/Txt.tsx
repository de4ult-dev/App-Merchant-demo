import { Platform, Text, TextProps, TextStyle } from "react-native";

import { colors } from "../theme";
import { fontFamily, NumberVariant, typeStyle, TypeVariant, Weight } from "../theme/type";
import { useLang } from "../state/settings";

/** The phone's large-text setting is followed up to here; past it, rows and bubbles break. */
export const MAX_FONT_SCALE = 1.3;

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
  // Android resolves text alignment against the paragraph direction, not the screen: inside a
  // right-to-left paragraph it renders "right" as left and "left" as right, which is why Arabic
  // text inside a stretched column hugged the left edge on the phone while the web build (where
  // "right" is absolute) looked correct. Ask for the opposite value there so the glyphs land on
  // the side we mean. iOS and web take the value as-is.
  const paragraphRtl = !ltr && rtl;
  const nativeTextAlign: TextStyle["textAlign"] =
    Platform.OS === "android" && paragraphRtl
      ? textAlign === "right" ? "left" : textAlign === "left" ? "right" : textAlign
      : textAlign;
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...rest}
      style={[
        {
          fontFamily: fontFamily[w],
          fontSize: t.fontSize,
          lineHeight: t.lineHeight,
          color: colors[color],
          textAlign: nativeTextAlign,
          writingDirection: ltr ? "ltr" : rtl ? "rtl" : "ltr",
          fontVariant: v.startsWith("price") || v === "stat" ? ["tabular-nums"] : undefined,
        },
        style,
      ]}
    />
  );
}
