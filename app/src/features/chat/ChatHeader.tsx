import { router } from "expo-router";
import { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { back, replace } from "../../lib/nav";
import { dark } from "../../theme/dark";
import { Icon, IconName } from "../../ui/Icon";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { Press } from "../../ui/Press";

/** The bar over a thread: back, avatar, name over a status line, then the thread's own buttons. */
export function ChatHeader({ avatar, title, subtitle, live, verified, onPress, pressLabel, actions, children }: {
  avatar: ReactNode;
  title: string;
  subtitle: string;
  /** Someone is typing: the status line turns green. */
  live?: boolean;
  verified?: boolean;
  onPress?: () => void;
  pressLabel?: string;
  actions?: ReactNode;
  /** A strip under the bar: the offer, or the filters. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: dark.card, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: dark.border }}>
      <Line gap={0} style={{ height: 60, paddingHorizontal: 4 }}>
        <HeaderButton icon="back" label={t("common.back")} onPress={() => (router.canGoBack() ? back() : replace("/messages"))} />
        <Press onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={pressLabel} style={{ flex: 1, minWidth: 0 }}>
          <Line gap={10}>
            {avatar}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="label" weight={600} numberOfLines={1} style={{ color: dark.ink, fontSize: 17, lineHeight: 24 }}>{title}</Txt>
              <Line gap={4}>
                <Txt v="caption" numberOfLines={1} style={{ flexShrink: 1, color: live ? dark.action : dark.muted, fontSize: 12.5, lineHeight: 17 }}>{subtitle}</Txt>
                {verified && !live ? <Icon name="verified" size={13} tint={dark.verified} /> : null}
              </Line>
            </View>
          </Line>
        </Press>
        {actions}
      </Line>
      {children}
    </View>
  );
}

export function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? dark.sunken : "transparent" })}>
      <Icon name={icon} size={22} tint={dark.ink} />
    </Press>
  );
}
