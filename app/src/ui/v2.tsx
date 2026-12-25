import { ReactNode } from "react";
import { Pressable, ScrollView, StyleProp, Switch, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { router } from "expo-router";

import { money } from "../lib/format";
import { back as goBack, replace } from "../lib/nav";
import { useLang } from "../state/settings";
import { v2 } from "../theme/v2";
import { ChevronForward, Icon, IconName } from "./Icon";
import { Txt } from "./Txt";

/**
 * The V2 building blocks the redone screens share, so every screen draws a header, a group of rows,
 * a price pill or a tab strip the same way. Rows set their own direction and write their order out
 * per language, the way the rest of the V2 screens do: Android takes alignment from the paragraph,
 * so nothing here relies on a direction inherited from an ancestor.
 */

/** A row whose children run from the reading edge: start first in both languages. */
export function Line({ children, gap = 8, style, align = "center" }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; align?: ViewStyle["alignItems"] }) {
  const rtl = useLang() === "ar";
  return <View style={[{ flexDirection: "row", direction: rtl ? "rtl" : "ltr", alignItems: align, gap }, style]}>{children}</View>;
}

/** The navy header of a tab-level screen: title and a line under it, an end control, and an optional chip row. */
export function NavyHeader({ title, sub, end, children, back }: { title: string; sub?: string; end?: ReactNode; children?: ReactNode; back?: boolean }) {
  const insets = useSafeAreaInsets();
  const rtl = useLang() === "ar";
  const { t } = useTranslation();
  return (
    <View style={{ backgroundColor: v2.color.primary, paddingTop: insets.top + 12, paddingBottom: children ? 14 : 18, gap: 12 }}>
      <Line gap={back ? 4 : 12} style={{ paddingHorizontal: back ? 8 : 18 }}>
        {back ? (
          <Pressable accessibilityLabel={t("common.back")} onPress={() => (router.canGoBack() ? goBack() : replace("/"))} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="back" tint="#ffffff" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
          <Txt v="title-lg" weight={700} style={{ color: "#ffffff", fontSize: back ? 22 : 26, lineHeight: back ? 30 : 36 }}>{title}</Txt>
          {sub ? <Txt v="caption" style={{ color: "#c9d3e1" }}>{sub}</Txt> : null}
        </View>
        {end}
      </Line>
      {children ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, flexDirection: "row", direction: rtl ? "rtl" : "ltr" }}>
          {children}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** A chip on the navy header: white when chosen, the tile navy when not. */
export function NavyChip({ label, on, onPress, count }: { label: string; on?: boolean; onPress?: () => void; count?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} style={{ height: 36, paddingHorizontal: 14, borderRadius: v2.radius.pill, backgroundColor: on ? "#ffffff" : v2.color.primaryTile, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
      <Txt v="label" weight={on ? 600 : 500} style={{ color: on ? v2.color.primary : "#ffffff", fontSize: 13.5, lineHeight: 20 }}>{label}</Txt>
      {count !== undefined ? <Txt v="caption" weight={600} ltr style={{ color: on ? v2.color.primary : "#c9d3e1", fontSize: 12.5, lineHeight: 18 }}>{String(count)}</Txt> : null}
    </Pressable>
  );
}

/** A chip on a light screen: navy when chosen, sunken grey when not. */
export function LightChip({ label, on, onPress, ltr }: { label: string; on?: boolean; onPress?: () => void; ltr?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} style={{ height: 36, paddingHorizontal: 14, borderRadius: v2.radius.pill, backgroundColor: on ? v2.color.primary : v2.color.sunken, alignItems: "center", justifyContent: "center" }}>
      <Txt v="label" weight={on ? 600 : 500} ltr={ltr} style={{ color: on ? "#ffffff" : v2.color.ink, fontSize: 13.5, lineHeight: 20 }}>{label}</Txt>
    </Pressable>
  );
}

/** A white group of rows on the page background, 16 in from the edges. */
export function Group({ title, children, style }: { title?: string; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={style}>
      {title ? <Txt v="caption" weight={600} style={{ color: v2.color.muted, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6 }}>{title}</Txt> : null}
      <View style={{ backgroundColor: v2.color.card, marginHorizontal: 16, borderRadius: v2.radius.card, overflow: "hidden" }}>{children}</View>
    </View>
  );
}

/** One row of a group: an optional icon tile, a title over a line, and whatever ends the row. */
export function Row({
  icon, title, sub, end, onPress, first, danger, chevron = !!onPress, minHeight = 56,
}: { icon?: IconName; title: ReactNode; sub?: ReactNode; end?: ReactNode; onPress?: () => void; first?: boolean; danger?: boolean; chevron?: boolean; minHeight?: number }) {
  const body = (
    <Line gap={12} style={{ paddingHorizontal: 16, paddingVertical: 10, minHeight, borderTopWidth: first ? 0 : 1, borderTopColor: v2.color.border }}>
      {icon ? (
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: danger ? v2.color.dangerSoft : v2.color.sunken, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={19} tint={danger ? v2.color.danger : v2.color.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
        {typeof title === "string" ? <Txt v="label" weight={500} style={{ color: danger ? v2.color.danger : v2.color.ink }}>{title}</Txt> : title}
        {sub ? (typeof sub === "string" ? <Txt v="caption" style={{ color: v2.color.muted }}>{sub}</Txt> : sub) : null}
      </View>
      {end}
      {chevron ? <ChevronForward /> : null}
    </Line>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: pressed ? v2.color.sunken : "transparent" })}>{body}</Pressable> : body;
}

/** The V2 switch: navy when on. */
export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  // activeThumbColor: react-native-web paints the "on" thumb its own teal otherwise.
  return <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: v2.color.primary, false: v2.color.borderStrong }} thumbColor="#ffffff" {...({ activeThumbColor: "#ffffff" } as object)} />;
}

/** An amber price pill: the platform's colour for money, wherever a price is shown small. */
export function PricePill({ value, size = "md", muted }: { value: number | null | undefined; size?: "md" | "sm"; muted?: boolean }) {
  const { t } = useTranslation();
  if (value === null || value === undefined) return null;
  const sm = size === "sm";
  return (
    <View style={{ flexDirection: "row", direction: "ltr", alignItems: "baseline", gap: 3, backgroundColor: muted ? "#ece6d8" : v2.color.accent, borderRadius: 9, paddingHorizontal: sm ? 8 : 10, paddingVertical: sm ? 2 : 4 }}>
      <Txt v="price-sm" weight={700} ltr style={{ color: muted ? "#6f747c" : v2.color.onAccent, fontSize: sm ? 13.5 : 15.5, lineHeight: sm ? 19 : 22 }}>{money(value)}</Txt>
      {sm ? null : <Txt v="caption" weight={600} style={{ color: muted ? "#6f747c" : v2.color.onAccent, fontSize: 11.5, lineHeight: 16 }}>{t("common.currency")}</Txt>}
    </View>
  );
}

/** The underlined tab strip of a pushed screen (active / closed, offers / news). */
export function TabStrip<T extends string>({ options, value, onChange }: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <Line gap={0} style={{ paddingHorizontal: 16, backgroundColor: v2.color.card, borderBottomWidth: 1, borderBottomColor: v2.color.border }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, height: 46, alignItems: "center", justifyContent: "center" }}>
            <Line gap={6}>
              <Txt v="label" weight={on ? 600 : 500} style={{ color: on ? v2.color.primary : v2.color.muted }}>{o.label}</Txt>
              {o.count !== undefined ? (
                <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: on ? v2.color.primary : v2.color.sunken, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="caption" weight={600} ltr style={{ color: on ? "#ffffff" : v2.color.ink, fontSize: 12, lineHeight: 16 }}>{String(o.count)}</Txt>
                </View>
              ) : null}
            </Line>
            <View style={{ position: "absolute", bottom: -1, left: 16, right: 16, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: on ? v2.color.primary : "transparent" }} />
          </Pressable>
        );
      })}
    </Line>
  );
}

/** A soft note: navy-soft for information, amber-soft for a warning about what a change does. */
export function Note({ children, tone = "info", style }: { children: ReactNode; tone?: "info" | "warn"; style?: ViewStyle }) {
  const warn = tone === "warn";
  return (
    <Line gap={8} align="flex-start" style={[{ backgroundColor: warn ? v2.color.accentSoft : v2.color.primarySoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }, style]}>
      <Icon name="info" size={18} tint={warn ? "#8a5a00" : v2.color.primary} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof children === "string" ? <Txt v="caption" style={{ color: v2.color.ink, lineHeight: 20 }}>{children}</Txt> : children}
      </View>
    </Line>
  );
}

/** The small "Offer" tag that marks an offer in a list or a chat preview. */
export function OfferTag() {
  const { t } = useTranslation();
  return (
    <View style={{ height: 20, paddingHorizontal: 6, borderRadius: 5, backgroundColor: v2.color.accentSoft, alignItems: "center", justifyContent: "center" }}>
      <Txt v="caption" weight={600} style={{ color: "#8a5a00", fontSize: 12, lineHeight: 16 }}>{t("v2.offerTag")}</Txt>
    </View>
  );
}
