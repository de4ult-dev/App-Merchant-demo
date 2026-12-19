import { useQuery } from "@tanstack/react-query";
import { Tabs } from "expo-router/tabs";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { notifications } from "../../api/endpoints";
import { usePush } from "../../lib/push";
import { colors } from "../../theme";
import { Icon, IconName } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

const TABS: { name: string; icon: IconName; label: string }[] = [
  { name: "prices", icon: "tag", label: "tabs.prices" },
  { name: "market", icon: "bag", label: "tabs.market" },
  { name: "messages", icon: "chat", label: "tabs.messages" },
  { name: "news", icon: "news", label: "tabs.news" },
  { name: "account", icon: "user", label: "tabs.account" },
];

/** The design system's TabBar: 64px, icon over label, primary when active, badge on messages. */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const counts = useQuery({ queryKey: ["notifications", "counts"], queryFn: notifications.counts, refetchInterval: 60_000 });
  const unreadMessages = counts.data?.messages ?? 0;
  return (
    <View style={{ flexDirection: "row", backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingBottom: insets.bottom, height: 64 + insets.bottom }}>
      {state.routes.map((route, i) => {
        const tab = TABS.find((x) => x.name === route.name);
        if (!tab) return null;
        const on = state.index === i;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => !on && navigateToTab(route.key)}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}
          >
            <View>
              <Icon name={tab.icon} color={on ? "primary" : "ink-muted"} strokeWidth={on ? 2.4 : 2} />
              {tab.name === "messages" && unreadMessages > 0 ? (
                <View style={{ position: "absolute", top: -4, end: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="caption" weight={700} color="on-accent" ltr style={{ fontSize: 11, lineHeight: 14 }}>{String(unreadMessages)}</Txt>
                </View>
              ) : null}
            </View>
            <Txt v="caption" weight={on ? 600 : 400} color={on ? "primary" : "ink-muted"}>{t(tab.label)}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  // The tabs only show for a signed-in merchant, so this is where the phone registers for push.
  usePush(true);
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} />}>
      {TABS.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} />)}
    </Tabs>
  );
}
