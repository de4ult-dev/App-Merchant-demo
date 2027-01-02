import { Tabs } from "expo-router/tabs";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Keyboard, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { LiveUpdates } from "../../features/chats/LiveUpdates";
import { badgeText, useUnreadMessages } from "../../features/chats/unread";
import { usePush } from "../../lib/push";
import { useAuth } from "../../state/auth";
import { dark } from "../../theme/dark";
import { Icon, IconName } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/**
 * WhatsApp's bar: chats, news, prices and the account. Offers live inside the merchants' room, so
 * the market keeps its route for old links but has no place here.
 */
const TABS: { name: string; icon: IconName; label: string }[] = [
  { name: "messages", icon: "chat", label: "tabs.messages" },
  { name: "news", icon: "news", label: "tabs.news" },
  { name: "prices", icon: "tag", label: "tabs.prices" },
  { name: "account", icon: "user", label: "tabs.account" },
];

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  const unreadMessages = useUnreadMessages(approved);
  // iPhone's home line may overlap the bar's empty edge. Android's buttons may not.
  const bottomPad = Platform.OS === "ios" ? Math.max(insets.bottom - 16, 0) : insets.bottom;

  const items = TABS.map((tab) => {
    const index = state.routes.findIndex((r) => r.name === tab.name);
    const on = state.index === index;
    const ink = on ? dark.ink : dark.subtle;
    return (
      <Pressable
        key={tab.name}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        onPress={() => !on && navigateToTab(state.routes[index].key)}
        style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 3 }}
      >
        <View style={{ width: 52, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: on ? dark.actionSoft : "transparent" }}>
          <Icon name={tab.icon} size={21} tint={on ? dark.actionInk : ink} strokeWidth={on ? 2.3 : 1.9} />
          {tab.name === "messages" && unreadMessages > 0 ? (
            <View style={{ position: "absolute", top: -3, end: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: dark.action, alignItems: "center", justifyContent: "center" }}>
              <Txt v="caption" weight={700} color="on-primary" ltr style={{ fontSize: 11, lineHeight: 14 }}>{badgeText(unreadMessages)}</Txt>
            </View>
          ) : null}
        </View>
        <Txt v="caption" weight={on ? 600 : 400} style={{ color: ink, fontSize: 11.5, lineHeight: 15 }}>{t(tab.label)}</Txt>
      </Pressable>
    );
  });
  return (
    <View style={{ flexDirection: "row", backgroundColor: dark.card, borderTopWidth: 1, borderTopColor: dark.border, paddingBottom: bottomPad, height: 64 + bottomPad }}>
      {items}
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
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  return (
    <>
    {approved ? <LiveUpdates /> : null}
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => (keyboardUp ? null : <TabBar {...p} />)}>
      {TABS.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} />)}
      <Tabs.Screen name="market" options={{ href: null }} />
    </Tabs>
    </>
  );
}
