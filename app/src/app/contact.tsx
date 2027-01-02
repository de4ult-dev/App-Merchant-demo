import Constants from "expo-constants";
import { push } from "../lib/nav";
import { useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { shadow } from "../theme";
import { v2 } from "../theme/v2";
import { ChevronForward, Icon, IconName } from "../ui/Icon";
import { Screen } from "../ui/kit";
import { ListRow, Sheet } from "../ui/Sheet";
import { Txt } from "../ui/Txt";
import { Group, Line, ScreenHeader, Row, useBottomSpace } from "../ui/layout";

/** Set EXPO_PUBLIC_SUPPORT_PHONE (e.g. 19XXX or 201XXXXXXXXX) once the client gives the number. */
const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE ?? "";
const OPEN_HOUR = 9;
const CLOSE_HOUR = 21;

/** Support is open every day 9 AM to 9 PM, Cairo time. */
function isOpenNow() {
  try {
    const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Cairo" }).format(new Date()));
    return h >= OPEN_HOUR && h < CLOSE_HOUR;
  } catch {
    const h = new Date().getHours();
    return h >= OPEN_HOUR && h < CLOSE_HOUR;
  }
}

/** Contact us: in-app message, call, and common questions. */
export default function Contact() {
  const bottom = useBottomSpace();
  const { t } = useTranslation();
  const [openQ, setOpenQ] = useState<number | null>(null);
  const [noNumber, setNoNumber] = useState(false);
  const open = isOpenNow();
  const version = Constants.expoConfig?.version ?? "1.0.0";

  const call = () => (SUPPORT_PHONE ? Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => undefined) : setNoNumber(true));

  return (
    <Screen top={false} bg="surface-page">
      {/*: whether someone answers right now is the first thing said, in the header. */}
      <ScreenHeader back title={t("contact.title")} sub={t("contact.hours")}>
        <Line gap={8} style={{ height: 32, paddingHorizontal: 12, borderRadius: v2.radius.pill, backgroundColor: v2.color.sunken }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: open ? v2.color.down : v2.color.subtle }} />
          <Txt v="caption" weight={600} style={{ color: open ? v2.color.down : v2.color.muted }}>{open ? t("contact.available") : t("contact.closedNow")}</Txt>
        </Line>
      </ScreenHeader>
      <ScrollView contentContainerStyle={{ paddingTop: 16, gap: 4, paddingBottom: bottom }}>
        <Line gap={12} style={{ paddingHorizontal: 16 }}>
          <Tile primary icon="chat" title={t("contact.message")} sub={t("contact.inApp")} onPress={() => push("/support")} />
          <Tile icon="phone" title={t("contact.call")} sub={SUPPORT_PHONE || t("contact.outsideApp")} onPress={call} />
        </Line>

        <Group title={t("contact.faq")}>
          {[1, 2, 3, 4, 5].map((n, i) => {
            const on = openQ === n;
            return (
              <Pressable key={n} onPress={() => setOpenQ(on ? null : n)} style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: v2.color.border, backgroundColor: on ? v2.color.sunken : v2.color.card }}>
                <Line gap={8}>
                  <Txt v="label" weight={on ? 600 : 500} style={{ flex: 1, color: on ? v2.color.primary : v2.color.ink }}>{t(`contact.q${n}`)}</Txt>
                  {on ? <Icon name="chevron-down" size={18} tint={v2.color.primary} /> : <ChevronForward />}
                </Line>
                {on ? <Txt v="body-sm" style={{ color: v2.color.muted, lineHeight: 22 }}>{t(`contact.a${n}`)}</Txt> : null}
              </Pressable>
            );
          })}
        </Group>

        <Group>
          <Row first icon="shield" title={t("contact.rules")} onPress={() => push("/rules")} />
        </Group>

        <Txt v="caption" color="ink-muted" align="center" style={{ marginTop: 8 }}>{t("contact.version", { v: version })}</Txt>
      </ScrollView>

      <Sheet open={noNumber} onClose={() => setNoNumber(false)} title={t("contact.call")} sub={t("contact.noNumber")}>
        <ListRow icon="chat" label={t("contact.message")} sub={t("contact.inApp")} onPress={() => { setNoNumber(false); push("/support"); }} last />
      </Sheet>
    </Screen>
  );
}

/**
 * One action card. The in-app message is the primary action (filled green), the call is tonal
 * (a dark card with a green icon). The pressed state is tracked in React rather than in
 * the Pressable style function, which the phone drops: that is what made these cards collapse
 * and overlap the section heading below them.
 */
function Tile({ icon, title, sub, onPress, primary }: { icon: IconName; title: string; sub: string; onPress: () => void; primary?: boolean }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      style={{ flex: 1 }}
    >
      <View
        style={{
          minHeight: 148,
          borderRadius: v2.radius.card,
          paddingVertical: 18,
          paddingHorizontal: 10,
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          backgroundColor: primary ? v2.color.primary : v2.color.card,
          borderWidth: primary ? 0 : 1,
          borderColor: v2.color.border,
          opacity: pressed ? 0.88 : 1,
          ...shadow.card,
        }}
      >
        <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: primary ? v2.color.sunken : v2.color.primarySoft }}>
          <Icon name={icon} size={24} color="primary" />
        </View>
        <Txt v="label" weight={700} color={primary ? "on-primary" : "ink"} align="center">{title}</Txt>
        <Txt v="caption" color={primary ? "on-primary" : "ink-muted"} align="center" numberOfLines={1} ltr={/\d/.test(sub)}>{sub}</Txt>
      </View>
    </Pressable>
  );
}
