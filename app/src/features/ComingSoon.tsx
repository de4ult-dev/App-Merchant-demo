import { View } from "react-native";
import { useTranslation } from "react-i18next";

import { useAuth } from "../state/auth";
import { colors } from "../theme";
import { Icon, IconName } from "../ui/Icon";
import { AppBar, Button, Screen } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { router } from "expo-router";

/** Placeholder for the tabs that come in phase 2 and 3. Market and messages also explain the review lock. */
export function ComingSoon({ title, icon, needsApproval }: { title: string; icon: IconName; needsApproval?: boolean }) {
  const { t } = useTranslation();
  const status = useAuth((s) => s.merchant?.merchant.status);
  const locked = needsApproval && status !== "approved";
  return (
    <Screen bg="surface-page">
      <AppBar title={title} onBack={false} />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors[locked ? "accent-soft" : "primary-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={locked ? "lock" : icon} size={32} color={locked ? "on-accent" : "primary"} />
        </View>
        <Txt v="title" align="center">{locked ? t("review.title") : title}</Txt>
        <Txt v="body" color="ink-muted" align="center">{locked ? t("review.sub") : t("common.soon")}</Txt>
        {locked ? <Button kind="secondary" label={t("review.check")} onPress={() => router.push("/review")} /> : null}
      </View>
    </Screen>
  );
}
