import { router } from "expo-router";
import { replace, back } from "../lib/nav";
import { ReactNode, useRef } from "react";
import { ActivityIndicator, Pressable, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";
import { useTranslation } from "react-i18next";

import { colors, radius, shadow } from "../theme";
import { fontFamily } from "../theme/type";
import { useIsRTL, useLang } from "../state/settings";
import { colourHex } from "../lib/colours";
import { money, moneyK, signed } from "../lib/format";
import { Icon, IconName } from "./Icon";
import { Txt } from "./Txt";

type C = keyof typeof colors;

// ---------------------------------------------------------------- Button
export function Button({
  label, onPress, kind = "primary", size = "md", icon, loading, disabled, full,
}: {
  label: string;
  onPress?: () => void;
  kind?: "primary" | "secondary" | "ghost" | "accent";
  size?: "md" | "sm";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
}) {
  const bg: Record<string, C | undefined> = { primary: "primary", accent: "accent", secondary: "surface", ghost: undefined };
  const fg: Record<string, C> = { primary: "on-primary", accent: "on-accent", secondary: "primary", ghost: "primary" };
  const off = disabled || loading;
  // A second tap that lands before the screen has reacted is the same tap: publishing an offer or
  // closing a sale must not run twice because the merchant pressed twice.
  const lastPress = useRef(0);
  const fire = () => {
    if (off) return;
    const now = Date.now();
    if (now - lastPress.current < 600) return;
    lastPress.current = now;
    onPress?.();
  };
  return (
    <Pressable
      onPress={onPress ? fire : undefined}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      style={({ pressed }) => ({ opacity: off ? 0.5 : pressed ? 0.85 : 1, alignSelf: full ? "stretch" : undefined, borderRadius: radius.md })}
    >
      {/* The button's own geometry sits on a plain View, so the icon and the label stay on one
          line and the height holds wherever the pressed-state style is not applied. */}
      <View
        style={{
          height: size === "md" ? 48 : 36,
          width: full ? "100%" : undefined,
          paddingHorizontal: size === "md" ? 20 : 12,
          borderRadius: radius.md,
          backgroundColor: bg[kind] ? colors[bg[kind]!] : "transparent",
          borderWidth: kind === "secondary" ? 1 : 0,
          borderColor: colors["border-strong"],
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        {loading ? <ActivityIndicator color={colors[fg[kind]]} /> : icon ? <Icon name={icon} size={18} color={fg[kind]} /> : null}
        <Txt v="label" weight={600} color={fg[kind]} numberOfLines={1}>{label}</Txt>
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- TextField
export function TextField({
  label, hint, error, ltr, ...input
}: TextInputProps & { label: string; hint?: string; error?: string; ltr?: boolean }) {
  const rtl = useIsRTL();
  const lang = useLang();
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Txt v="label">{label}</Txt>
        {hint ? <Txt v="caption" color="ink-muted">{hint}</Txt> : null}
      </View>
      <TextInput
        placeholderTextColor={colors["ink-subtle"]}
        {...input}
        style={{
          height: 48,
          borderRadius: radius.md,
          borderWidth: error ? 2 : 1,
          borderColor: error ? colors.danger : colors["border-strong"],
          backgroundColor: colors.surface,
          paddingHorizontal: 12,
          fontFamily: fontFamily[400],
          fontSize: lang === "ar" ? 16 : 15,
          color: colors.ink,
          textAlign: ltr ? (rtl ? "right" : "left") : rtl ? "right" : "left",
          writingDirection: ltr ? "ltr" : rtl ? "rtl" : "ltr",
        }}
      />
      {error ? <Txt v="caption" color="danger">{error}</Txt> : null}
    </View>
  );
}

// ---------------------------------------------------------------- PriceChange
/**
 * The move pill. Design system: up is red with an arrow and a plus, down is teal with an
 * arrow and a minus. A price that did not move renders nothing at all: a row with no move
 * has no pill and no gap where one would be.
 */
export function PriceChange({ delta, size = "md" }: { delta: number; size?: "md" | "sm" }) {
  if (!delta) return null;
  const up = delta > 0;
  const fg: C = up ? "price-up" : "price-down";
  const bg: C = up ? "price-up-soft" : "price-down-soft";
  const md = size === "md";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: md ? 10 : 8,
        height: md ? 28 : 24,
        borderRadius: radius.pill,
        backgroundColor: colors[bg],
        direction: "ltr",
      }}
    >
      <Svg width={9} height={7} viewBox="0 0 8 6">
        <Path d={up ? "M4 0L8 6H0z" : "M4 6L0 0h8z"} fill={colors[fg]} />
      </Svg>
      <Txt v="price-sm" weight={600} color={fg} ltr style={{ fontSize: md ? 15 : 13 }}>{signed(delta)}</Txt>
    </View>
  );
}

// ---------------------------------------------------------------- PhoneThumb
/** No product photos in the catalog yet: a drawn phone tinted with the variant colour. */
export function PhoneThumb({ colour, size = 56 }: { colour?: string | null; size?: number }) {
  const body = colourHex(colour);
  return (
    <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: colors["surface-sunken"], alignItems: "center", justifyContent: "center" }}>
      <Svg width={size * 0.5} height={size * 0.78} viewBox="0 0 28 44">
        <Rect x={1} y={1} width={26} height={42} rx={5} fill={body} stroke="rgba(0,0,0,0.15)" />
        <Rect x={3} y={4} width={22} height={34} rx={2} fill="rgba(255,255,255,0.18)" />
      </Svg>
    </View>
  );
}

// ---------------------------------------------------------------- Chip / Segmented
export function Chip({ label, on, onPress, count }: { label: string; on?: boolean; onPress?: () => void; count?: number }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        height: 36, paddingHorizontal: 14, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: 6,
        backgroundColor: on ? colors.primary : colors.surface, borderWidth: on ? 0 : 1, borderColor: colors.border,
      }}
    >
      <Txt v="label" weight={on ? 600 : 500} color={on ? "on-primary" : "ink"}>{label}</Txt>
      {count !== undefined ? <Txt v="caption" color={on ? "on-primary-muted" : "ink-muted"} ltr>{String(count)}</Txt> : null}
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: "row", backgroundColor: colors["surface-sunken"], borderRadius: radius.md, padding: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[{ flex: 1, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 4 }, on && { backgroundColor: colors.surface, ...shadow.card }]}
          >
            <Txt v="label" weight={on ? 600 : 500} color={on ? "primary" : "ink-muted"}>{o.label}</Txt>
            {o.count !== undefined ? <Txt v="label" weight={on ? 600 : 500} color={on ? "primary" : "ink-muted"} ltr>{String(o.count)}</Txt> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- Layout
export function Screen({ children, bg = "surface-page", top = true }: { children: ReactNode; bg?: C; top?: boolean }) {
  const insets = useSafeAreaInsets();
  return <View style={{ flex: 1, backgroundColor: colors[bg], paddingTop: top ? insets.top : 0 }}>{children}</View>;
}

export function AppBar({
  title, sub, right, onBack, bg = "surface",
}: { title?: string; sub?: string; right?: ReactNode; onBack?: (() => void) | false; bg?: C }) {
  const { t } = useTranslation();
  return (
    <View
      style={{
        backgroundColor: colors[bg],
        direction: useLang() === "ar" ? "rtl" : "ltr",
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 8,
        paddingVertical: 8,
        gap: 4,
        minHeight: 56,
      }}
    >
      {onBack !== false ? (
        <Pressable
          accessibilityLabel={t("common.back")}
          onPress={() => (onBack ? onBack() : router.canGoBack() ? back() : replace("/"))}
          style={{ width: 44, height: 44, flexShrink: 0, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="back" />
        </Pressable>
      ) : <View style={{ width: 8, flexShrink: 0 }} />}
      {/* The title block hugs the edge the language reads from, so a title that is shorter
          than its row cannot end up stranded on the wrong side. flex-start is that edge in
          both languages: it follows the direction set on the row above. */}
      <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
        {title ? <Txt v="title" numberOfLines={1}>{title}</Txt> : null}
        {sub ? <Txt v="caption" color="ink-muted">{sub}</Txt> : null}
      </View>
      {right}
    </View>
  );
}

export function IconButton({ name, onPress, label, color = "ink", badge, filled }: { name: IconName; onPress?: () => void; label: string; color?: C; badge?: number; filled?: boolean }) {
  const lastPress = useRef(0);
  const fire = () => {
    const now = Date.now();
    if (now - lastPress.current < 600) return;
    lastPress.current = now;
    onPress?.();
  };
  return (
    <Pressable accessibilityLabel={label} onPress={onPress ? fire : undefined} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
      <Icon name={name} color={color} filled={filled} />
      {badge ? (
        <View style={{ position: "absolute", top: 6, end: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
          <Txt v="caption" weight={700} color="on-accent" ltr style={{ fontSize: 11, lineHeight: 14 }}>{badge > 99 ? "99+" : String(badge)}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, ...shadow.card, overflow: "hidden" }, style]}>{children}</View>;
}

export function SectionHeader({ title, end }: { title: string; end?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }}>
      <Txt v="caption" weight={600} color="ink-muted">{title}</Txt>
      {end}
    </View>
  );
}

// ---------------------------------------------------------------- PriceRow
export function PriceRow({
  model, meta, price, delta, colour, onPress, extra, last, nameOnly,
}: { model: string; meta?: string; price: number | null; delta: number; colour?: string | null; onPress?: () => void; extra?: ReactNode; last?: boolean; /** A picker: the name is what the row is for, and the price lives on the phone's own page. */ nameOnly?: boolean }) {
  const lang = useLang();
  const rtl = lang === "ar";
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors["surface-sunken"] : colors.surface,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border,
      })}
    >
      {/*
        The row carries its own direction and every block has an explicit size, so nothing
        here depends on an inherited direction or on a child's intrinsic width. That is what
        a device needs: when the geometry lived in the Pressable style function the row
        collapsed into a column there, and an implicit main-axis size let the price push the
        row wider than the card.
      */}
      <View
        style={{
          width: "100%",
          direction: rtl ? "rtl" : "ltr",
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 14,
          paddingVertical: 10,
          overflow: "hidden",
        }}
      >
        <View style={{ width: 56, flexShrink: 0 }}>
          <PhoneThumb colour={colour} />
        </View>
        <View style={{ flex: 1, flexBasis: 0, minWidth: 0, gap: 2, alignItems: rtl ? "flex-end" : "flex-start", overflow: "hidden" }}>
          {/* The name wraps to a second line instead of being cut to "Apple iPhon…", and the
              storage line under it does the same instead of ending in "…". */}
          <Txt v="label" weight={600} ltr numberOfLines={2}>{model}</Txt>
          {meta ? <Txt v="caption" color="ink-muted" numberOfLines={2}>{meta}</Txt> : null}
          {extra}
        </View>
        {/* The number, then its currency, reading the way the language reads. */}
        {/* 84 rather than 116: a compact price ("40.7k ج.م") needs less than half of what the
            full thousands did, and the name column gets the difference. */}
        {nameOnly ? null : <View style={{ width: 84, flexShrink: 0, direction: "ltr", alignItems: rtl ? "flex-start" : "flex-end", gap: 4 }}>
          {/* One left-to-right flow with the two parts in the order the language reads them:
              in Arabic the currency sits to the left of the number, exactly as it does on the
              phone page, instead of being pushed to the far side of the row. */}
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
            {rtl ? <Txt v="caption" color="ink-muted" ltr>{"ج.م"}</Txt> : null}
            <Txt v="price-row" ltr>{moneyK(price)}</Txt>
            {rtl ? null : <Txt v="caption" color="ink-muted" ltr>{"EGP"}</Txt>}
          </View>
          <PriceChange delta={delta} size="sm" />
        </View>}
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- States
export function StateView({ kind, onRetry, title, body }: { kind: "loading" | "error" | "empty"; onRetry?: () => void; title?: string; body?: string }) {
  const { t } = useTranslation();
  // Centred in the space the list gives it, with a floor so an empty list still looks
  // deliberate instead of a line of text stuck to the top of the screen.
  if (kind === "loading") {
    return (
      <View style={{ flexGrow: 1, minHeight: 220, padding: 40, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <View style={{ flexGrow: 1, minHeight: 220, padding: 32, alignItems: "center", justifyContent: "center", gap: 8 }}>
      <Txt v="label" weight={600} align="center">{title ?? (kind === "error" ? t("common.errorTitle") : t("common.empty"))}</Txt>
      {body ? <Txt v="body-sm" color="ink-muted" align="center">{body}</Txt> : null}
      {kind === "error" && onRetry ? <Button kind="secondary" size="sm" icon="refresh" label={t("common.retry")} onPress={onRetry} /> : null}
    </View>
  );
}

export { signed };
