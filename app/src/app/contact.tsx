import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { colors, radius, shadow } from "../theme";
import { ChevronForward, Icon, IconName } from "../ui/Icon";
import { AppBar, Card, Screen, SectionHeader } from "../ui/kit";
import { ListRow, Sheet } from "../ui/Sheet";
import { Txt } from "../ui/Txt";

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

/** Screen 30 · Contact us: in-app message, call, WhatsApp, and common questions. */
export default function Contact() {
  const { t } = useTranslation();
  const [openQ, setOpenQ] = useState<number | null>(null);
  const [noNumber, setNoNumber] = useState(false);
  const open = isOpenNow();
  const version = Constants.expoConfig?.version ?? "1.0.0";

  const call = () => (SUPPORT_PHONE ? Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => undefined) : setNoNumber(true));
  const whatsapp = () => {
    if (!SUPPORT_PHONE) return setNoNumber(true);
    const intl = SUPPORT_PHONE.replace(/^0/, "20").replace(/\D/g, "");
    Linking.openURL(`https://wa.me/${intl}`).catch(() => undefined);
  };

  return (
    <Screen>
      <AppBar title={t("contact.title")} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: open ? colors["success-soft"] : colors["surface-sunken"] }}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: open ? colors.success : colors["ink-subtle"], borderWidth: 4, borderColor: open ? "rgba(15,118,110,0.25)" : "rgba(0,0,0,0.08)" }} />
          <View style={{ flex: 1 }}>
            <Txt v="label" weight={700} color={open ? "success" : "ink-muted"}>{open ? t("contact.available") : t("contact.closedNow")}</Txt>
            <Txt v="body-sm">{t("contact.hours")}</Txt>
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <Tile icon="chat" title={t("contact.message")} sub={t("contact.inApp")} onPress={() => router.push("/support")} />
          <Tile icon="phone" title={t("contact.call")} sub={SUPPORT_PHONE || "—"} onPress={call} />
          <Tile icon="chat" title={t("contact.whatsapp")} sub={t("contact.sameNumber")} onPress={whatsapp} tone="success" />
        </View>

        <SectionHeader title={t("contact.faq")} />
        <Card style={{ marginTop: -8 }}>
          {[1, 2, 3, 4, 5].map((n, i) => {
            const on = openQ === n;
            return (
              <Pressable key={n} onPress={() => setOpenQ(on ? null : n)} style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 8, borderBottomWidth: i === 4 ? 0 : 1, borderBottomColor: colors.border }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Txt v="body" weight={500} style={{ flex: 1 }}>{t(`contact.q${n}`)}</Txt>
                  {on ? <Icon name="chevron-down" size={18} color="ink-subtle" /> : <ChevronForward />}
                </View>
                {on ? <Txt v="body-sm" color="ink-muted">{t(`contact.a${n}`)}</Txt> : null}
              </Pressable>
            );
          })}
        </Card>

        <Card>
          <ListRow label={t("contact.rules")} onPress={() => router.push("/rules")} last />
        </Card>

        <Txt v="caption" color="ink-muted" align="center" style={{ marginTop: 8 }}>{t("contact.version", { v: version })}</Txt>
      </ScrollView>

      <Sheet open={noNumber} onClose={() => setNoNumber(false)} title={t("contact.call")} sub={t("contact.noNumber")}>
        <ListRow icon="chat" label={t("contact.message")} sub={t("contact.inApp")} onPress={() => { setNoNumber(false); router.push("/support"); }} last />
      </Sheet>
    </Screen>
  );
}

function Tile({ icon, title, sub, onPress, tone = "primary" }: { icon: IconName; title: string; sub: string; onPress: () => void; tone?: "primary" | "success" }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: 16, alignItems: "center", gap: 6, ...shadow.card }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: tone === "success" ? colors["success-soft"] : colors["primary-soft"], alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} color={tone === "success" ? "success" : "primary"} />
      </View>
      <Txt v="label" weight={700}>{title}</Txt>
      <Txt v="caption" color="ink-muted" ltr={/\d/.test(sub)}>{sub}</Txt>
    </Pressable>
  );
}
