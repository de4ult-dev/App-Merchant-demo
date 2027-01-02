import { ReactNode } from "react";
import { ScrollView, StyleProp, Switch, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { router } from "expo-router";

import { money } from "../lib/format";
import { back as goBack, replace } from "../lib/nav";
import { useLang } from "../state/settings";
import { dark } from "../theme/dark";
import { v2 } from "../theme/v2";
import { ChevronForward, Icon, IconName } from "./Icon";
import { Txt } from "./Txt";
import { Press } from "./Press";

/**
 * Shared layout pieces: headers, grouped rows, price pills, tab strips. Each row sets its own
 * direction because Android takes alignment from the paragraph, not from an ancestor.
 */

/** Room under a scrolling page: clear of Android's buttons, or of the gesture line. */
export function useBottomSpace(extra = 24) {
  return useSafeAreaInsets().bottom + extra;
}

/** A row whose children run from the reading edge: start first in both languages. */
export function Line({ children, gap = 8, style, align = "center" }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; align?: ViewStyle["alignItems"] }) {
  const rtl = useLang() === "ar";
  return <View style={[{ flexDirection: "row", direction: rtl ? "rtl" : "ltr", alignItems: align, gap }, style]}>{children}</View>;
}

/** The head of a screen: a big title on the page itself, a line under it, an end control, and an optional chip row. */
export function ScreenHeader({ title, sub, end, children, back }: { title: string; sub?: string; end?: ReactNode; children?: ReactNode; back?: boolean }) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  return (
    <View style={{ backgroundColor: v2.color.page, paddingTop: insets.top + 8, paddingBottom: 10, gap: 12 }}>
      <Line gap={back ? 4 : 12} style={{ paddingStart: back ? 6 : 16, paddingEnd: 16, minHeight: 46 }}>
        {back ? (
          <Press accessibilityRole="button" accessibilityLabel={t("common.back")} onPress={() => (router.canGoBack() ? goBack() : replace("/"))} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="back" />
          </Press>
        ) : null}
        <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
          <Txt v="title-lg" weight={700} style={{ fontSize: back ? 21 : 28, lineHeight: back ? 30 : 40 }}>{title}</Txt>
          {sub ? <Txt v="caption" style={{ color: v2.color.muted }}>{sub}</Txt> : null}
        </View>
        {end}
      </Line>
      {children ? <ChipRow>{children}</ChipRow> : null}
    </View>
  );
}

/** Chips on one line that scrolls sideways. */
export function ChipRow({ children }: { children: ReactNode }) {
  const rtl = useLang() === "ar";
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, flexDirection: "row", direction: rtl ? "rtl" : "ltr" }}>
      {children}
    </ScrollView>
  );
}

/** A filter chip: filled green when chosen, outlined when not. */
export function Chip({ label, on, onPress, count, ltr }: { label: string; on?: boolean; onPress?: () => void; count?: number | string; ltr?: boolean }) {
  const ink = on ? dark.actionInk : v2.color.muted;
  return (
    <Press
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      style={{ height: 36, paddingHorizontal: 15, borderRadius: v2.radius.pill, borderWidth: 1, borderColor: on ? dark.actionSoft : v2.color.border, backgroundColor: on ? dark.actionSoft : "transparent", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}
    >
      <Txt v="label" weight={on ? 600 : 500} ltr={ltr} style={{ color: ink, fontSize: 13.5, lineHeight: 20 }}>{label}</Txt>
      {count !== undefined ? <Txt v="caption" weight={600} ltr style={{ color: ink, fontSize: 12.5, lineHeight: 18 }}>{String(count)}</Txt> : null}
    </Press>
  );
}

/** A round icon button that sits at the end of a header. */
export function RoundButton({ icon, label, onPress, primary }: { icon: IconName; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Press
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: primary ? v2.color.primary : v2.color.sunken, opacity: pressed ? 0.75 : 1 })}
    >
      <Icon name={icon} size={primary ? 25 : 21} tint={primary ? v2.color.onPrimary : v2.color.ink} strokeWidth={primary ? 2.6 : 2} />
    </Press>
  );
}

/** A number over its name; a button when it leads somewhere, lit when it is the chosen filter. */
export function StatTile({ value, label, icon, tint = v2.color.ink, on, onPress }: { value: string; label: string; icon?: IconName; tint?: string; on?: boolean; onPress: () => void }) {
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={`${label} ${value}`}
      style={({ pressed }) => ({ flex: 1, minHeight: 72, paddingVertical: 10, paddingHorizontal: 6, borderRadius: v2.radius.card, borderWidth: 1.5, borderColor: on ? tint : "transparent", backgroundColor: pressed ? v2.color.sunken : v2.color.card, alignItems: "center", justifyContent: "center", gap: 2 })}
    >
      <Line gap={5}>
        {icon ? <Icon name={icon} size={16} tint={tint} strokeWidth={2.8} /> : null}
        <Txt v="price" ltr style={{ color: tint, fontSize: 21, lineHeight: 28 }}>{value}</Txt>
      </Line>
      <Txt v="caption" numberOfLines={1} align="center" style={{ color: v2.color.muted }}>{label}</Txt>
    </Press>
  );
}

/** A card of rows on the page, 16 in from the edges. */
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
          <Icon name={icon} size={19} tint={danger ? v2.color.danger : v2.color.ink} />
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
  return onPress ? <Press onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: pressed ? v2.color.sunken : "transparent" })}>{body}</Press> : body;
}

/** Switch, green when on. */
export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  // activeThumbColor: react-native-web paints the "on" thumb its own teal otherwise.
  return <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: v2.color.primary, false: v2.color.borderStrong }} thumbColor="#ffffff" {...({ activeThumbColor: "#ffffff" } as object)} />;
}

/** An amber price pill: the platform's colour for money, wherever a price is shown small. */
export function PricePill({ value, size = "md", muted }: { value: number | null | undefined; size?: "md" | "sm"; muted?: boolean }) {
  const { t } = useTranslation();
  const sm = size === "sm";
  return (
    <View style={{ flexDirection: "row", direction: "ltr", alignItems: "baseline", gap: 3, backgroundColor: muted ? v2.color.sunken : v2.color.accent, borderRadius: 9, paddingHorizontal: sm ? 8 : 10, paddingVertical: sm ? 2 : 4 }}>
      <Txt v="price-sm" weight={700} ltr style={{ color: muted ? v2.color.subtle : v2.color.onAccent, fontSize: sm ? 13.5 : 15.5, lineHeight: sm ? 19 : 22 }}>{value ? money(value) : t("market.noPriceShort")}</Txt>
      {sm || !value ? null : <Txt v="caption" weight={600} style={{ color: muted ? v2.color.subtle : v2.color.onAccent, fontSize: 11.5, lineHeight: 16 }}>{t("common.currency")}</Txt>}
    </View>
  );
}

/** The underlined tab strip of a pushed screen (active / closed, offers / news). */
export function TabStrip<T extends string>({ options, value, onChange }: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <Line gap={0} style={{ paddingHorizontal: 16, backgroundColor: v2.color.page, borderBottomWidth: 1, borderBottomColor: v2.color.border }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, height: 46, alignItems: "center", justifyContent: "center" }}>
            <Line gap={6}>
              <Txt v="label" weight={on ? 600 : 500} style={{ color: on ? v2.color.primary : v2.color.muted }}>{o.label}</Txt>
              {o.count !== undefined ? (
                <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: on ? v2.color.primary : v2.color.sunken, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="caption" weight={600} ltr style={{ color: on ? v2.color.onPrimary : v2.color.ink, fontSize: 12, lineHeight: 16 }}>{String(o.count)}</Txt>
                </View>
              ) : null}
            </Line>
            <View style={{ position: "absolute", bottom: -1, left: 16, right: 16, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: on ? v2.color.primary : "transparent" }} />
          </Press>
        );
      })}
    </Line>
  );
}

/** A soft note: green-soft for information, amber-soft for a warning about what a change does. */
export function Note({ children, tone = "info", style }: { children: ReactNode; tone?: "info" | "warn"; style?: ViewStyle }) {
  const warn = tone === "warn";
  return (
    <Line gap={8} align="flex-start" style={[{ backgroundColor: warn ? v2.color.accentSoft : v2.color.primarySoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }, style]}>
      <Icon name="info" size={18} tint={warn ? v2.color.accent : v2.color.primary} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof children === "string" ? <Txt v="caption" style={{ color: v2.color.ink, lineHeight: 20 }}>{children}</Txt> : children}
      </View>
    </Line>
  );
}
