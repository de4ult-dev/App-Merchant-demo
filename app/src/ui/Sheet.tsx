import { ReactNode, useState } from "react";
import { Modal, Pressable, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTranslation } from "react-i18next";

import { useSettings } from "../state/settings";
import { colors, radius } from "../theme";
import { ChevronForward, Icon, IconName } from "./Icon";
import { Txt } from "./Txt";

type C = keyof typeof colors;

/** A bottom sheet on a dimmed backdrop. Tapping outside closes it. */
export function Sheet({ open, onClose, title, sub, children }: { open: boolean; onClose: () => void; title?: string; sub?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const lang = useSettings((s) => s.lang);
  const { t } = useTranslation();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      {/* The sheet is pinned to the bottom of the screen and capped by the space it has, so a
          long sheet scrolls inside itself instead of running off the bottom edge. */}
      <View style={{ flex: 1, direction: lang === "ar" ? "rtl" : "ltr", justifyContent: "flex-end" }}>
        <Pressable onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15, 23, 42, 0.45)" }} accessibilityLabel="close" />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + 12, maxHeight: "85%" }}>
          <View style={{ alignItems: "center", paddingTop: 8 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors["border-strong"] }} />
          </View>
          {/* Every sheet carries the same close control at the edge the language ends on, so a
              sheet is never only dismissable by its backdrop. The title block keeps its own
              padding, so the button cannot crowd it. */}
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8, gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 8, gap: 2 }}>
              {title ? <Txt v="title">{title}</Txt> : null}
              {sub ? <Txt v="body-sm" color="ink-muted">{sub}</Txt> : null}
            </View>
            <CloseButton onPress={onClose} label={t("common.closeSheet")} />
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 4 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** One choice inside a sheet: a radio when `selected` is given, a plain action otherwise. */
export function SheetOption({ label, sub, selected, danger, icon, onPress }: { label: string; sub?: string; selected?: boolean; danger?: boolean; icon?: IconName; onPress: () => void }) {
  const rtl = useSettings((s) => s.lang) === "ar";
  // Pressed state lives in React: the phone drops a Pressable's style function, and with it the
  // border, the surface and the margins that make a row look like something you can press.
  const [pressed, setPressed] = useState(false);
  // In Arabic the row reads from the right, so the radio leads: it sits at the right edge and
  // the label follows it. In English the label leads and the radio closes the row.
  const radio = selected !== undefined ? (
    <View style={{ width: 22, height: 22, flexShrink: 0, borderRadius: 11, borderWidth: 2, borderColor: selected ? colors.primary : colors["border-strong"], alignItems: "center", justifyContent: "center" }}>
      {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
    </View>
  ) : null;
  const label_ = (
    <View style={{ flex: 1, minWidth: 0, paddingVertical: 8, gap: 2, alignItems: "flex-start" }}>
      <Txt v="body" weight={selected ? 600 : 400} color={danger ? "danger" : "ink"}>{label}</Txt>
      {sub ? <Txt v="caption" color="ink-muted">{sub}</Txt> : null}
    </View>
  );
  const leading = icon ? <View style={{ width: 20, flexShrink: 0 }}><Icon name={icon} size={20} color={danger ? "danger" : "ink-muted"} /></View> : null;
  return (
    <Pressable onPress={onPress} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} accessibilityRole="button" accessibilityState={{ selected }} style={{ marginHorizontal: 16, marginBottom: 8 }}>
      <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: selected ? colors.primary : colors.border, backgroundColor: pressed ? colors["surface-sunken"] : colors.surface, overflow: "hidden" }}>
        {/* Geometry on a plain View with its own direction, every block sized: nothing is left to
            an inherited direction or to a child's intrinsic width. */}
        <View
          style={{
          direction: rtl ? "rtl" : "ltr",
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          minHeight: 56,
          paddingHorizontal: 16,
          width: "100%",
        }}
      >
        {/* The row starts on the side the language reads from: the radio leads in Arabic, and a
            row with only an icon leads with the icon there too, so nothing sits stranded at the
            far edge away from its label. */}
          {rtl ? <>{radio ?? leading}{label_}{radio ? leading : null}</> : <>{leading}{label_}{radio}</>}
        </View>
      </View>
    </Pressable>
  );
}

/** The settings-style row used on the account screens: icon tile, label, value, chevron. */
export function ListRow({
  icon, label, sub, value, valueColor = "ink-muted", badge, onPress, last, danger, chevron = true, children,
}: {
  icon?: IconName;
  label: string;
  sub?: string;
  value?: string;
  valueColor?: C;
  badge?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  danger?: boolean;
  chevron?: boolean;
  children?: ReactNode;
}) {
  const rtl = useSettings((s) => s.lang) === "ar";
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors["surface-sunken"] : colors.surface,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border,
      })}
    >
      {/* Geometry on a plain View, with its own direction and explicit child sizes: a
          Pressable style function is not the same code path on every platform, and when it
          is dropped the row stacks into a column. */}
      <View
        style={{
          direction: rtl ? "rtl" : "ltr",
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 14,
          minHeight: 60,
          paddingVertical: 8,
        }}
      >
      {icon ? (
        <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors["surface-sunken"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={20} color={danger ? "danger" : "ink"} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="body" weight={500} color={danger ? "danger" : "ink"}>{label}</Txt>
        {badge}
        {sub ? <Txt v="caption" color="ink-muted">{sub}</Txt> : null}
        {children}
      </View>
      {value ? <Txt v="body-sm" color={valueColor} weight={valueColor === "success" ? 600 : 400} style={{ maxWidth: "50%" }} numberOfLines={1}>{value}</Txt> : null}
      {chevron && onPress && !danger ? <ChevronForward /> : null}
      </View>
    </Pressable>
  );
}

/** A label/sub row with a switch at the end (screen 28). */
export function ToggleRow({ label, sub, value, onChange, last, children }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; last?: boolean; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, minHeight: 60, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="body" weight={500}>{label}</Txt>
        {sub ? <Txt v="caption" color="ink-muted">{sub}</Txt> : null}
        {children}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors["ink-subtle"], true: colors.primary }}
        thumbColor={colors.surface}
        {...({ activeThumbColor: colors.surface } as object)}
      />
    </View>
  );
}

/** The sheet's close control: a plain button whose own geometry is static, with the pressed
 *  look tracked in React so the phone cannot drop it. */
function CloseButton({ onPress, label }: { onPress: () => void; label: string }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={{ width: 40, height: 40, flexShrink: 0 }}
    >
      <View style={{ flex: 1, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors["border-strong"] : colors["surface-sunken"] }}>
        <Icon name="x" size={18} color="ink-muted" />
      </View>
    </Pressable>
  );
}
