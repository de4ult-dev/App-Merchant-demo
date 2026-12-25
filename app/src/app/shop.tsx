import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { push } from "../lib/nav";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { fileSource } from "../api/client";
import { merchants } from "../api/endpoints";
import { monthYear } from "../lib/dates";
import { ltr, prettyMobile } from "../lib/format";
import { placeLabel } from "../lib/governorates";
import { useAuth } from "../state/auth";
import { useLang } from "../state/settings";
import { colors } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Screen } from "../ui/kit";
import { ListRow, Sheet } from "../ui/Sheet";
import { Txt } from "../ui/Txt";
import { v2 } from "../theme/v2";
import { Group, Line, NavyHeader, Note } from "../ui/v2";

/** "•••• 3456": only the last four digits of the registry number are shown. */
const masked = (v: string | null | undefined) => (v ? ltr(`•••• ${v.slice(-4)}`) : "—");
/** "0101 •••• 5678" */
function maskedMobile(m: string | null | undefined) {
  if (!m) return "—";
  const digits = prettyMobile(m).replace(/\s/g, "");
  return digits.length >= 8 ? ltr(`${digits.slice(0, 4)} •••• ${digits.slice(-4)}`) : digits;
}

/**
 * Screen 27 · Shop details. Read view of what merchants see and what is only for review.
 * Editing opens the registration form (15/15b), which sends the account back for review
 * when a reviewed field changes. The logo can be changed here directly.
 */
export default function Shop() {
  const { t } = useTranslation();
  const lang = useLang();
  const mine = useAuth((s) => s.merchant);
  const user = useAuth((s) => s.user);
  const [busy, setBusy] = useState(false);
  const [mobileNote, setMobileNote] = useState(false);
  const m = mine?.merchant;
  if (!m) return <Screen><AppBar title={t("shopInfo.title")} /></Screen>;
  const approved = m.status === "approved";
  const edit = () => push("/edit-shop");
  const review = <ReviewTag />;

  async function changeLogo() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: true, aspect: [1, 1] });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    setBusy(true);
    try {
      await merchants.upload("logo", { uri: a.uri, name: a.fileName ?? `logo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", width: a.width, height: a.height });
      await useAuth.getState().refreshMerchant();
    } catch {
      // The avatar stays as it was; nothing else to undo.
    } finally {
      setBusy(false);
    }
  }

  const docIsId = m.identityDocument === "national_id";
  const docPhoto = docIsId ? m.files.nationalIdPhoto : m.files.registryPhoto;
  const since = monthYear(m.createdAt ?? m.account?.createdAt, lang);

  return (
    <Screen top={false}>
      {/* V2: the shop's face sits on the same navy band as the account tab it opens from. */}
      <NavyHeader back title={t("shopInfo.title")} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ alignItems: "center", gap: 6, paddingTop: 4, paddingBottom: 24, backgroundColor: v2.color.primary, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }}>
          <Pressable onPress={changeLogo} accessibilityLabel={t("shopInfo.logo")} style={{ width: 96, height: 96 }}>
            <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: v2.color.primaryTile, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {m.files.logo ? (
                <Image source={fileSource(m.files.logo)} style={{ width: 96, height: 96 }} contentFit="cover" />
              ) : (
                <Txt v="hero" style={{ color: "#ffffff" }}>{m.displayName.slice(0, 1).toUpperCase()}</Txt>
              )}
              {busy ? <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={colors.primary} /></View> : null}
            </View>
            <View style={{ position: "absolute", bottom: 0, end: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: v2.color.primary }}>
              <Icon name="camera" size={16} tint={v2.color.onAccent} />
            </View>
          </Pressable>
          <Line gap={6}>
            <Txt v="title" weight={700} style={{ color: "#ffffff" }}>{m.displayName}</Txt>
            {approved ? <Icon name="verified" size={20} tint={v2.color.badgeInk} /> : null}
          </Line>
          {approved ? (
            <Line gap={4} style={{ backgroundColor: "rgba(255,255,255,0.10)", borderRadius: v2.radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Icon name="check" size={14} tint={v2.color.badgeInk} />
              <Txt v="caption" weight={600} style={{ color: v2.color.badgeInk }}>
                {docIsId ? t("account.verifiedId") : t("account.verifiedRegistry")}
              </Txt>
            </Line>
          ) : (
            <View style={{ backgroundColor: v2.color.accentSoft, borderRadius: v2.radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Txt v="caption" weight={600} style={{ color: "#8a5a00" }}>{t(`status.${m.status}`)}</Txt>
            </View>
          )}
          {since ? <Txt v="caption" style={{ color: "#c9d3e1" }}>{t("shopInfo.since", { d: since })}</Txt> : null}
        </View>

        <Group title={t("shopInfo.public")}>
          <ListRow label={m.hasShop ? t("shopInfo.shopName") : t("shopInfo.name")} value={m.displayName} badge={m.hasShop ? review : undefined} onPress={edit} />
          <ListRow label={t("shopInfo.area")} value={placeLabel(m.area, m.governorate, lang) || "—"} onPress={edit} last />
        </Group>

        <Line gap={6} style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6 }}>
          <Icon name="lock" size={15} tint={v2.color.muted} />
          <Txt v="caption" weight={600} style={{ color: v2.color.muted }}>{t("shopInfo.private")}</Txt>
        </Line>
        <Group>
          <ListRow label={t("shopInfo.owner")} value={m.contactName} onPress={edit} />
          {!docIsId ? <ListRow label={t("shopInfo.registry")} value={masked(m.commercialRegistryNumber)} badge={review} onPress={edit} /> : null}
          <ListRow
            label={docIsId ? t("shopInfo.idPhoto") : t("shopInfo.registryPhoto")}
            value={docPhoto ? t("shopInfo.uploaded") : t("shopInfo.notUploaded")}
            badge={review}
            onPress={edit}
          />
          <ListRow label={t("shopInfo.mobile")} value={maskedMobile(user?.mobile ?? m.account?.mobile)} onPress={() => setMobileNote(true)} last />
        </Group>

        <Note style={{ marginHorizontal: 16, marginTop: 16 }}>{t("shopInfo.note")}</Note>
      </ScrollView>

      <Sheet open={mobileNote} onClose={() => setMobileNote(false)} title={t("shopInfo.mobile")} sub={t("shopInfo.mobileNote")}>
        <ListRow icon="chat" label={t("account.contact")} onPress={() => { setMobileNote(false); push("/contact"); }} last />
      </Sheet>
    </Screen>
  );
}

function ReviewTag() {
  const { t } = useTranslation();
  return (
    <View style={{ alignSelf: "flex-start", backgroundColor: v2.color.accentSoft, borderRadius: 6, paddingHorizontal: 6 }}>
      <Txt v="caption" weight={600} style={{ color: "#8a5a00" }}>{t("shopInfo.needsReview")}</Txt>
    </View>
  );
}
