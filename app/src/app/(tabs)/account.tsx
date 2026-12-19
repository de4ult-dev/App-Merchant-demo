import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { prettyMobile } from "../../lib/format";
import { useAuth } from "../../state/auth";
import { useSettings } from "../../state/settings";
import { colors } from "../../theme";
import { ChevronForward, Icon } from "../../ui/Icon";
import { AppBar, Card, Screen, SectionHeader, Segmented } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

/** Screen 10 (phase 1 slice): who you are, your status, language, sign out. The rest comes in phase 3. */
export default function Account() {
  const { t } = useTranslation();
  const mine = useAuth((s) => s.merchant);
  const user = useAuth((s) => s.user);
  const lang = useSettings((s) => s.lang);
  const m = mine?.merchant;
  const approved = m?.status === "approved";
  return (
    <Screen>
      <AppBar title={t("account.title")} onBack={false} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ alignItems: "center", gap: 6, padding: 20 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors["primary-soft"], alignItems: "center", justifyContent: "center" }}>
            <Txt v="title-lg" color="primary">{(m?.displayName ?? "؟").slice(0, 1)}</Txt>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Txt v="title">{m?.displayName ?? ""}</Txt>
            {approved ? <Icon name="verified" size={18} color="primary" /> : null}
          </View>
          {user ? <Txt v="body-sm" color="ink-muted" ltr>{prettyMobile(user.mobile)}</Txt> : null}
          {m ? (
            <View style={{ paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, backgroundColor: colors[approved ? "success-soft" : "accent-soft"] }}>
              <Txt v="caption" weight={600} color={approved ? "success" : "on-accent"}>{t(`status.${m.status}`)}</Txt>
            </View>
          ) : null}
        </View>

        <SectionHeader title={t("account.status")} />
        <Card style={{ marginHorizontal: 16 }}>
          <Row icon="store" label={t("account.shop")} onPress={() => router.push(approved ? "/edit-shop" : "/review")} />
        </Card>

        <SectionHeader title={t("account.language")} />
        <View style={{ marginHorizontal: 16 }}>
          <Segmented
            value={lang}
            onChange={(v) => useSettings.getState().setLang(v)}
            options={[{ value: "ar", label: t("account.arabic") }, { value: "en", label: t("account.english") }]}
          />
        </View>

        <Card style={{ marginHorizontal: 16, marginTop: 24 }}>
          <Row icon="logout" label={t("account.logout")} danger onPress={() => useAuth.getState().signOut()} />
        </Card>
      </ScrollView>
    </Screen>
  );
}

function Row({ icon, label, onPress, danger }: { icon: "store" | "logout"; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, height: 56 }}>
      <Icon name={icon} size={20} color={danger ? "danger" : "ink-muted"} />
      <Txt v="body" color={danger ? "danger" : "ink"} style={{ flex: 1 }}>{label}</Txt>
      {!danger ? <ChevronForward /> : null}
    </Pressable>
  );
}
