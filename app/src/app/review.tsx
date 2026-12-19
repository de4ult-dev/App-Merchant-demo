import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { StepState } from "../api/types";
import { useAuth } from "../state/auth";
import { colors, radius, shadow } from "../theme";
import { Icon } from "../ui/Icon";
import { Button, Screen } from "../ui/kit";
import { Txt } from "../ui/Txt";

/** Screen 16 · Under review. Also shows rejected / suspended with the admin's reason. */
export default function Review() {
  const { t } = useTranslation();
  const mine = useAuth((s) => s.merchant);
  const [refreshing, setRefreshing] = useState(false);
  if (!mine) return null;
  const m = mine.merchant;
  const byId = m.identityDocument === "national_id" || !m.hasShop;
  const blocked = m.status === "rejected" || m.status === "suspended";

  async function check() {
    setRefreshing(true);
    const fresh = await useAuth.getState().refreshMerchant().catch(() => null);
    setRefreshing(false);
    if (fresh?.merchant.status === "approved") router.replace("/prices");
  }

  const steps: [string, StepState][] = [
    [t("review.step1"), mine.steps.mobileVerified],
    [t("review.step2"), mine.steps.applicationReceived],
    [byId ? t("review.step3Id") : t("review.step3"), mine.steps.registryReview],
    [t("review.step4"), mine.steps.marketAccess === "open" ? "done" : "pending"],
  ];

  return (
    <Screen bg="surface">
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 32, gap: 16 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={check} />}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors[blocked ? "danger-soft" : "accent-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={blocked ? "info" : "clock"} size={36} color={blocked ? "danger" : "on-accent"} />
        </View>
        <Txt v="title-lg">{m.status === "rejected" ? t("review.rejected") : m.status === "suspended" ? t("review.suspended") : t("review.title")}</Txt>
        {blocked ? (
          m.statusReason ? <Txt v="body" color="ink-muted">{t("review.reason")}: {m.statusReason}</Txt> : null
        ) : (
          <Txt v="body" color="ink-muted" style={{ marginTop: -8 }}>{t("review.sub")}</Txt>
        )}

        {!blocked ? (
          <View>
            {steps.map(([label, s], i) => {
              const done = s === "done";
              const now = s === "in_progress";
              return (
                <View key={i} style={{ flexDirection: "row", gap: 12, minHeight: 40 }}>
                  <View style={{ alignItems: "center" }}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: done ? colors.success : now ? colors.accent : colors["border-strong"], backgroundColor: done ? colors.success : colors.surface, alignItems: "center", justifyContent: "center" }}>
                      {done ? <Icon name="check" size={14} color="on-primary" strokeWidth={3} /> : now ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                    </View>
                    {i < steps.length - 1 ? <View style={{ width: 2, flex: 1, backgroundColor: done ? colors.success : colors.border }} /> : null}
                  </View>
                  <Txt v="body" weight={now ? 600 : 400} color={s === "pending" ? "ink-muted" : "ink"} style={{ flex: 1 }}>{label}</Txt>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors["primary-soft"], alignItems: "center", justifyContent: "center" }}>
            <Icon name="store" color="primary" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="caption" color="ink-muted">{t("review.sent")}</Txt>
            <Txt v="label" weight={600}>{m.displayName}</Txt>
            <Txt v="caption" color="ink-muted">
              {[m.area, m.governorate].filter(Boolean).join("، ")} · {m.identityDocument === "commercial_registry" ? t("review.registry") : m.identityDocument === "national_id" ? t("review.nationalId") : t("review.noDoc")}
            </Txt>
          </View>
          <Pressable onPress={() => router.push("/edit-shop")}><Txt v="label" weight={600} color="primary">{t("review.edit")}</Txt></Pressable>
        </View>
      </ScrollView>

      <View style={{ padding: 16, gap: 8, backgroundColor: colors.surface, ...shadow.sheet }}>
        <Txt v="caption" color="ink-muted" align="center">{t("review.meanwhile")}</Txt>
        <Button label={t("review.cta")} onPress={() => router.replace("/prices")} full />
        <Button kind="ghost" label={t("review.check")} icon="refresh" onPress={check} loading={refreshing} full />
      </View>
    </Screen>
  );
}
