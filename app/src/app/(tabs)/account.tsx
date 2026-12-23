import { useFocusEffect } from "expo-router";
import { push } from "../../lib/nav";
import { Image } from "expo-image";
import { useCallback, useState } from "react";
import { Alert, DevSettings, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { fileSource } from "../../api/client";
import { merchants } from "../../api/endpoints";
import { useCounters } from "../../api/hooks";
import { monthYear } from "../../lib/dates";
import { placeLabel } from "../../lib/governorates";
import { useAuth } from "../../state/auth";
import { needsDirectionRestart, useSettings } from "../../state/settings";
import { colors, radius } from "../../theme";
import { Icon } from "../../ui/Icon";
import { Button, Card, SectionHeader } from "../../ui/kit";
import { ListRow, Sheet, SheetOption } from "../../ui/Sheet";
import { Txt } from "../../ui/Txt";
import { DevSoundsRow } from "../../features/notifications/DevSounds";

/** Screen 10 · Account, with the language sheet (31) and the privacy note. */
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
  const verifiedLine = approved ? (m?.identityDocument === "national_id" ? t("account.verifiedId") : t("account.verifiedRegistry")) : null;
  const place = placeLabel(m?.area, m?.governorate, lang);
  const since = monthYear(m?.createdAt ?? m?.account?.createdAt, lang);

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
    <View style={{ flex: 1, backgroundColor: colors["surface-page"] }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ backgroundColor: colors.primary, paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 20, borderBottomLeftRadius: radius.header, borderBottomRightRadius: radius.header, gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {m?.files.logo ? (
                <Image source={fileSource(m.files.logo)} style={{ width: 68, height: 68 }} contentFit="cover" />
              ) : (
                <Txt v="title-lg" color="on-accent">{(m?.displayName ?? "؟").slice(0, 1).toUpperCase()}</Txt>
              )}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Txt v="title" color="on-primary" numberOfLines={1} style={{ flexShrink: 1 }}>{m?.displayName ?? ""}</Txt>
                {approved ? <Icon name="verified" size={18} color="on-primary" /> : null}
              </View>
              {verifiedLine ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="check" size={14} color="price-down-inverse" />
                  <Txt v="caption" color="price-down-inverse">{verifiedLine}</Txt>
                </View>
              ) : m ? (
                <Pressable onPress={() => push("/review")} style={{ alignSelf: "flex-start", paddingHorizontal: 8, borderRadius: 999, backgroundColor: colors.accent }}>
                  <Txt v="caption" weight={600} color="on-accent">{t(`status.${m.status}`)}</Txt>
                </Pressable>
              ) : null}
              <Txt v="caption" color="on-primary-muted">{[place, since ? t("account.memberSince", { d: since }) : null].filter(Boolean).join(" · ")}</Txt>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Stat value={c?.cards.activePosts} label={t("account.activeOffers")} onPress={() => push("/my-offers")} />
            <Stat value={c?.cards.following} label={t("account.following")} onPress={() => push("/following")} />
            <Stat value={c?.cards.chats} label={t("account.chats")} onPress={() => push("/messages")} />
          </View>
        </View>

        <SectionHeader title={t("account.activity")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ListRow icon="tag" label={t("account.myOffers")} value={c ? String(c.rows.postsOpen) : undefined} onPress={() => push("/my-offers")} />
          <ListRow icon="bell" label={t("account.phonesIFollow")} value={c ? String(c.rows.followedModels + c.rows.followedBrands) : undefined} onPress={() => push("/following")} />
          <ListRow icon="bookmark" label={t("account.savedNews")} value={c ? String(c.rows.saved) : undefined} onPress={() => push("/saved")} last />
        </Card>

        <SectionHeader title={t("account.section")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ListRow
            icon="file"
            label={t("account.shopRegistry")}
            value={m ? t(`status.${m.status}`) : undefined}
            valueColor={approved ? "success" : "on-accent"}
            onPress={() => push(approved ? "/shop" : "/review")}
          />
          <ListRow icon="bell" label={t("account.notifications")} onPress={() => push("/notification-settings")} />
          <ListRow icon="globe" label={t("account.language")} value={lang === "ar" ? t("account.arabic") : t("account.english")} onPress={() => setSheet("lang")} />
          <ListRow icon="lock" label={t("account.privacy")} value={t("account.numberHidden")} onPress={() => setSheet("privacy")} last />
        </Card>

        <SectionHeader title={t("account.help")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ListRow icon="help" label={t("account.rules")} onPress={() => push("/rules")} />
          <ListRow icon="chat" label={t("account.contact")} onPress={() => push("/contact")} last />
        </Card>

        <Card style={{ marginHorizontal: 16, marginTop: 24 }}>
          <ListRow icon="logout" label={t("account.logout")} danger onPress={() => setSheet("logout")} last />
        </Card>

        {/* Development builds only: hears both notification sounds without a second phone. */}
        {__DEV__ ? <DevSoundsRow /> : null}
      </ScrollView>

      <Sheet open={sheet === "lang"} onClose={() => setSheet(null)} title={t("langSheet.title")} sub={t("langSheet.sub")}>
        <SheetOption label="العربية" selected={lang === "ar"} onPress={() => pickLang("ar")} />
        <SheetOption label="English" selected={lang === "en"} onPress={() => pickLang("en")} />
      </Sheet>
      <Sheet open={sheet === "privacy"} onClose={() => setSheet(null)} title={t("account.privacy")}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 16 }}>
          <Txt v="body" color="ink-muted">{t("account.privacyNote")}</Txt>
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

function Stat({ value, label, onPress }: { value?: number; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1, backgroundColor: colors["primary-tile"], borderRadius: radius.md, paddingVertical: 10, alignItems: "center", gap: 2 }}>
      <Txt v="stat" color="on-primary" ltr>{value === undefined ? "—" : String(value)}</Txt>
      <Txt v="caption" color="on-primary-muted">{label}</Txt>
    </Pressable>
  );
}
