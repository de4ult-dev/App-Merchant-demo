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
import { useAuth } from "../../state/auth";
import { needsDirectionRestart, useSettings } from "../../state/settings";
import { v2 } from "../../theme/v2";
import { ChevronForward, Icon, IconName } from "../../ui/Icon";
import { Button } from "../../ui/kit";
import { Sheet, SheetOption } from "../../ui/Sheet";
import { Txt } from "../../ui/Txt";
import { DevSoundsRow } from "../../features/notifications/DevSounds";

/**
 * Screen 09 · Account, to the V2 frame.
 *
 * Measured off the frame at 394dp wide: page margin 18, the navy header 220 tall with the merchant
 * card 100 tall inside it ending 16 above the header's bottom edge, cards of 56dp rows, 15 between
 * cards, a 40dp icon circle, and the shop details behind the card rather than in a row of its own.
 */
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
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View
          style={{
            backgroundColor: v2.color.primary,
            paddingTop: insets.top + 8,
            paddingHorizontal: 18,
            paddingBottom: 16,
            gap: 12,
          }}
        >
          <Txt v="title" weight={600} color="on-primary" align="start">{t("account.title")}</Txt>

          {/* The card is the way into the shop's own screen: tap it, not a row. */}
          <Pressable
            onPress={() => push(approved ? "/shop" : "/review")}
            accessibilityRole="button"
            accessibilityLabel={t("account.shop")}
            style={{
              height: 100,
              backgroundColor: v2.color.primaryTile,
              borderRadius: v2.radius.input,
              padding: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="body" weight={600} color="on-primary" numberOfLines={1}>{m?.displayName ?? ""}</Txt>
              {place ? (
                <Txt v="caption" color="on-primary-muted" numberOfLines={1}>{place}</Txt>
              ) : null}
              {approved ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    alignSelf: "flex-start",
                    gap: 4,
                    marginTop: 4,
                    paddingHorizontal: 8,
                    height: 22,
                    borderRadius: v2.radius.pill,
                    backgroundColor: "rgba(255,255,255,0.10)",
                  }}
                >
                  <Icon name="verified" size={13} tint={v2.color.badgeInk} strokeWidth={v2.icon.stroke} />
                  <Txt v="caption" weight={500} style={{ color: v2.color.badgeInk, fontSize: 12, lineHeight: 18 }}>
                    {t("account.verifiedBadge")}
                  </Txt>
                </View>
              ) : m ? (
                <View style={{ alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 10, height: 22, justifyContent: "center", borderRadius: v2.radius.pill, backgroundColor: v2.color.accent }}>
                  <Txt v="caption" weight={500} style={{ color: v2.color.onAccent, fontSize: 12, lineHeight: 18 }}>{t(`status.${m.status}`)}</Txt>
                </View>
              ) : null}
            </View>

            <View style={{ width: 60, height: 60, borderRadius: v2.radius.input, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {m?.files.logo ? (
                <Image source={fileSource(m.files.logo)} style={{ width: 60, height: 60 }} contentFit="cover" />
              ) : (
                <Txt v="title" weight={600} style={{ color: v2.color.onAccent, fontSize: 24, lineHeight: 32 }}>
                  {(m?.displayName ?? "؟").slice(0, 1).toUpperCase()}
                </Txt>
              )}
            </View>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 18, paddingTop: 15, gap: 15 }}>
          <Group>
            <Row icon="package" label={t("account.myOffersShort")} value={c ? t("account.openCount", { n: c.rows.postsOpen }) : undefined} onPress={() => push("/my-offers")} />
            <Row icon="star" label={t("account.followedShort")} value={follows === undefined ? undefined : String(follows)} onPress={() => push("/following")} />
            <Row icon="bookmark" label={t("account.savedNews")} onPress={() => push("/saved")} last />
          </Group>

          <Group>
            <Row icon="bell" label={t("account.notifications")} onPress={() => push("/notification-settings")} />
            <Row icon="globe" label={t("account.language")} value={lang === "ar" ? t("account.english") : t("account.arabic")} onPress={() => setSheet("lang")} />
            <Row icon="help" label={t("account.support")} onPress={() => push("/contact")} last />
          </Group>

          <Group>
            <Row icon="logout" label={t("account.logout")} danger onPress={() => setSheet("logout")} last />
          </Group>

          {/* The frame has no row for these two, so they sit under the sign-out card as small
              links: nothing a merchant could reach before is lost. */}
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 18, paddingTop: 2 }}>
            <Link label={t("account.rules")} onPress={() => push("/rules")} />
            <Link label={t("account.privacy")} onPress={() => setSheet("privacy")} />
          </View>

          {/* Development builds only: hears both notification sounds without a second phone. */}
          {__DEV__ ? <DevSoundsRow /> : null}
        </View>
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

/** A white card of 56dp rows, divided by hairlines. */
function Group({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: v2.color.card, borderRadius: v2.radius.card, borderWidth: 1, borderColor: v2.color.border, overflow: "hidden" }}>
      {children}
    </View>
  );
}

function Row({
  icon, label, value, onPress, danger, last,
}: { icon: IconName; label: string; value?: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        height: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: v2.color.sunken,
      }}
    >
      <View
        style={{
          width: v2.icon.circle,
          height: v2.icon.circle,
          borderRadius: v2.icon.circle / 2,
          backgroundColor: danger ? v2.color.dangerSoft : v2.color.sunken,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={20} tint={danger ? v2.color.danger : v2.color.primary} strokeWidth={v2.icon.stroke} />
      </View>
      <Txt v="label" weight={500} numberOfLines={1} style={{ flex: 1, color: danger ? v2.color.danger : v2.color.ink }}>
        {label}
      </Txt>
      {value ? <Txt v="caption" style={{ color: v2.color.subtle }}>{value}</Txt> : null}
      <ChevronForward size={18} color={danger ? "danger" : "ink-subtle"} />
    </Pressable>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <Txt v="caption" style={{ color: v2.color.subtle, textDecorationLine: "underline" }}>{label}</Txt>
    </Pressable>
  );
}
