import { useQuery } from "@tanstack/react-query";
import { Tabs } from "expo-router/tabs";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Keyboard, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { notifications } from "../../api/endpoints";
import { usePush } from "../../lib/push";
import { colors } from "../../theme";
import { Icon, IconName } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/**
 * V2: four tabs, and the app opens on the chats. The open market is the room itself now, with its
 * "offers only" chip, so the old market tab stays as a route (links into it still work) but has
 * no place on the bar.
 */
const TABS: { name: string; icon: IconName; label: string }[] = [
  { name: "messages", icon: "chat", label: "tabs.messages" },
  { name: "prices", icon: "tag", label: "tabs.prices" },
  { name: "news", icon: "news", label: "tabs.news" },
  { name: "account", icon: "user", label: "tabs.account" },
];

/** The design system's TabBar: 64px, icon over label, primary when active, badge on messages. */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const counts = useQuery({ queryKey: ["notifications", "counts"], queryFn: notifications.counts, refetchInterval: 60_000 });
  const unreadMessages = counts.data?.messages ?? 0;
  // The full home-indicator inset (34 on an iPhone) left a tall white strip under the labels. The
  // indicator only needs part of it to stay clear of the tabs.
  const bottomPad = insets.bottom > 0 ? Math.max(insets.bottom - 16, 10) : 0;
  return (
    <View style={{ flexDirection: "row", backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingBottom: bottomPad, height: 56 + bottomPad }}>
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
            style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 1 }}
          >
            {/* A short bar over the tab that is open, instead of a heavier icon and label. */}
            <View style={{ position: "absolute", top: 0, width: 18, height: 3, borderBottomStartRadius: 3, borderBottomEndRadius: 3, backgroundColor: on ? colors.primary : "transparent" }} />
            <View>
              <Icon name={tab.icon} size={21} color={on ? "primary" : "ink-subtle"} strokeWidth={on ? 2.2 : 1.9} />
              {tab.name === "messages" && unreadMessages > 0 ? (
                <View style={{ position: "absolute", top: -4, end: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="caption" weight={700} color="on-accent" ltr style={{ fontSize: 11, lineHeight: 14 }}>{String(unreadMessages)}</Txt>
                </View>
              ) : null}
            </View>
            <Txt v="caption" weight={on ? 600 : 400} color={on ? "primary" : "ink-subtle"} style={{ fontSize: 11, lineHeight: 14 }}>{t(tab.label)}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/** True while the software keyboard is up, so the tab bar can step aside and let the composer
 *  sit directly on the keyboard instead of above a bar that has nothing to do with typing. */
function useKeyboardUp() {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setUp(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

export default function TabsLayout() {
  // The tabs only show for a signed-in merchant, so this is where the phone registers for push.
  usePush(true);
  const keyboardUp = useKeyboardUp();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => (keyboardUp ? null : <TabBar {...p} />)}>
      {TABS.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} />)}
      <Tabs.Screen name="market" options={{ href: null }} />
    </Tabs>
  );
}
