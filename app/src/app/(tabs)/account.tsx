import { useFocusEffect } from "expo-router";
import { push } from "../../lib/nav";
import { Image } from "expo-image";
import { useCallback, useState } from "react";
import { Alert, DevSettings, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { fileSource } from "../../api/client";
import { merchants } from "../../api/endpoints";
import { useCounters } from "../../api/hooks";
import { useAuth } from "../../state/auth";
import { needsDirectionRestart, useSettings } from "../../state/settings";
import { v2 } from "../../theme/v2";
import { ChevronForward, Icon } from "../../ui/Icon";
import { Button } from "../../ui/kit";
import { Group, Line, Row, StatTile } from "../../ui/layout";
import { Sheet, SheetOption } from "../../ui/Sheet";
import { Txt } from "../../ui/Txt";
import { Press } from "../../ui/Press";

/** Account tab: the merchant's card, his numbers, then grouped settings rows. */
export default function Account() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const mine = useAuth((s) => s.merchant);
  const lang = useSettings((s) => s.lang);
  const counters = useCounters();
  const [sheet, setSheet] = useState<null | "lang" | "privacy" | "logout">(null);
  const m = mine?.merchant;
  const approved = m?.status === "approved";

  useFocusEffect(
    useCallback(() => {
      counters.refetch();
    }, [counters.refetch]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  const c = counters.data;
  const place = [m?.area, m?.governorate].filter(Boolean).join("، ");
  const follows = c ? c.rows.followedModels + c.rows.followedBrands : undefined;

  const pickLang = (l: "ar" | "en") => {
    setSheet(null);
    if (l === lang) return;
    const flip = needsDirectionRestart(l);
    useSettings.getState().setLang(l);
    // Keep the backend in step so its own texts (notifications) come in the same language.
    merchants.settings({ language: l }).catch(() => undefined);
    // Android takes the direction from a native flag, which only lands on the next launch.
    if (flip) {
      Alert.alert(t("restart.title"), t("restart.body"), [
        { text: t("common.back"), style: "cancel" },
        ...(Platform.OS !== "web" && typeof DevSettings?.reload === "function"
          ? [{ text: t("restart.now"), onPress: () => DevSettings.reload() }]
          : []),
      ]);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: v2.color.page }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 24, gap: 14 }}>
        {/* The whole card is the way into the shop's own screen. */}
        <Press
          onPress={() => push(approved ? "/shop" : "/review")}
          accessibilityRole="button"
          accessibilityLabel={t("account.shop")}
          style={({ pressed }) => ({ marginHorizontal: 16, borderRadius: 22, backgroundColor: pressed ? v2.color.sunken : v2.color.card })}
        >
          <Line gap={14} style={{ padding: 16 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, flexShrink: 0, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {m?.files.logo ? (
                <Image source={fileSource(m.files.logo)} style={{ width: 72, height: 72 }} contentFit="cover" />
              ) : (
                <Txt v="title" weight={700} align="center" style={{ color: v2.color.onAccent, fontSize: 28, lineHeight: 38 }}>{(m?.displayName ?? "؟").slice(0, 1).toUpperCase()}</Txt>
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2, alignItems: "flex-start" }}>
              <Line gap={6} style={{ maxWidth: "100%" }}>
                <Txt v="title" weight={700} numberOfLines={1} style={{ flexShrink: 1 }}>{m?.displayName ?? ""}</Txt>
                {approved ? <Icon name="verified" size={18} tint={v2.color.down} /> : null}
              </Line>
              {place ? <Txt v="caption" color="ink-muted" numberOfLines={1}>{place}</Txt> : null}
              {!approved && m ? (
                <View style={{ paddingHorizontal: 10, height: 24, justifyContent: "center", borderRadius: v2.radius.pill, backgroundColor: v2.color.accentSoft }}>
                  <Txt v="caption" weight={600} style={{ color: v2.color.accent }}>{t(`status.${m.status}`)}</Txt>
                </View>
              ) : null}
            </View>
            <ChevronForward />
          </Line>
        </Press>

        <Line gap={10} style={{ paddingHorizontal: 16 }}>
          <StatTile value={c ? String(c.rows.postsOpen) : "–"} label={t("account.myOffersShort")} tint={v2.color.accent} onPress={() => push("/my-offers")} />
          <StatTile value={follows === undefined ? "–" : String(follows)} label={t("account.following")} onPress={() => push("/following")} />
          <StatTile value={c ? String(c.rows.saved) : "–"} label={t("account.savedNews")} onPress={() => push("/saved")} />
        </Line>

        <Group>
          <Row first icon="bell" title={t("account.notifications")} onPress={() => push("/notification-settings")} />
          <Row icon="globe" title={t("account.language")} end={<Txt v="caption" color="ink-subtle">{lang === "ar" ? t("account.arabic") : t("account.english")}</Txt>} onPress={() => setSheet("lang")} />
        </Group>
        <Group>
          <Row first icon="help" title={t("account.support")} onPress={() => push("/contact")} />
          <Row icon="file" title={t("account.rules")} onPress={() => push("/rules")} />
          <Row icon="lock" title={t("account.privacy")} onPress={() => setSheet("privacy")} />
        </Group>
        <Group>
          <Row first icon="logout" title={t("account.logout")} danger chevron={false} onPress={() => setSheet("logout")} />
        </Group>
      </ScrollView>

      <Sheet open={sheet === "lang"} onClose={() => setSheet(null)} title={t("langSheet.title")} sub={t("langSheet.sub")}>
        <SheetOption label="العربية" selected={lang === "ar"} onPress={() => pickLang("ar")} />
        <SheetOption label="English" selected={lang === "en"} onPress={() => pickLang("en")} />
      </Sheet>
      <Sheet open={sheet === "privacy"} onClose={() => setSheet(null)} title={t("account.privacy")}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 16 }}>
          <Txt v="body" style={{ color: v2.color.muted }}>{t("account.privacyNote")}</Txt>
          <Button label={t("common.back")} kind="secondary" onPress={() => setSheet(null)} full />
        </View>
      </Sheet>
      <Sheet open={sheet === "logout"} onClose={() => setSheet(null)} title={t("account.logoutConfirm")}>
        <SheetOption icon="logout" label={t("account.logout")} danger onPress={() => { setSheet(null); useAuth.getState().signOut(); }} />
        <SheetOption icon="x" label={t("common.back")} onPress={() => setSheet(null)} />
      </Sheet>
    </View>
  );
}
