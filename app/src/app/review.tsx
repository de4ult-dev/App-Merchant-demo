import { push, replace } from "../lib/nav";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { StepState } from "../api/types";
import { useAuth } from "../state/auth";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { shadow } from "../theme";
import { v2 } from "../theme/v2";
import { Icon } from "../ui/Icon";
import { Button, Screen } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { Group, Line, Row } from "../ui/v2";

/** Screen 16 · Under review. Also shows rejected / suspended with the admin's reason. */
export default function Review() {
  const { t } = useTranslation();
  const mine = useAuth((s) => s.merchant);
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();
  if (!mine) return null;
  const m = mine.merchant;
  const byId = m.identityDocument === "national_id" || !m.hasShop;
  const blocked = m.status === "rejected" || m.status === "suspended";

  async function check() {
    setRefreshing(true);
    const fresh = await useAuth.getState().refreshMerchant().catch(() => null);
    setRefreshing(false);
    if (fresh?.merchant.status === "approved") replace("/messages");
  }

  const steps: [string, StepState][] = [
    [t("review.step1"), mine.steps.mobileVerified],
    [t("review.step2"), mine.steps.applicationReceived],
    [byId ? t("review.step3Id") : t("review.step3"), mine.steps.registryReview],
    [t("review.step4"), mine.steps.marketAccess === "open" ? "done" : "pending"],
  ];

  return (
    <Screen top={false} bg="surface-page">
      {/* V2: the state of the application is the header itself, in the room's navy. */}
      <View style={{ backgroundColor: v2.color.primary, paddingTop: insets.top + 28, paddingBottom: 22, paddingHorizontal: 20, gap: 10 }}>
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: blocked ? v2.color.dangerSoft : v2.color.primaryTile, alignItems: "center", justifyContent: "center" }}>
          <Icon name={blocked ? "info" : "clock"} size={28} tint={blocked ? v2.color.danger : v2.color.accent} />
        </View>
        <Txt v="title-lg" weight={700} style={{ color: "#ffffff", fontSize: 24, lineHeight: 34 }}>
          {m.status === "rejected" ? t("review.rejected") : m.status === "suspended" ? t("review.suspended") : t("review.title")}
        </Txt>
        {blocked ? (
          m.statusReason ? <Txt v="body-sm" style={{ color: "#c9d3e1" }}>{t("review.reason")}: {m.statusReason}</Txt> : null
        ) : (
          <Txt v="body-sm" style={{ color: "#c9d3e1" }}>{t("review.sub")}</Txt>
        )}
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={check} />}>
        {!blocked ? (
          <Group>
            {steps.map(([label, s], i) => {
              const done = s === "done";
              const now = s === "in_progress";
              return (
                <Line key={i} gap={12} style={{ paddingHorizontal: 16, paddingVertical: 13, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: v2.color.border }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: done ? 0 : 2, borderColor: now ? v2.color.accent : v2.color.border, backgroundColor: done ? v2.color.followInk : v2.color.card, alignItems: "center", justifyContent: "center" }}>
                    {done ? <Icon name="check" size={15} tint="#ffffff" strokeWidth={3} /> : now ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: v2.color.accent }} /> : null}
                  </View>
                  <Txt v="label" weight={now ? 600 : 500} style={{ flex: 1, color: s === "pending" ? v2.color.muted : v2.color.ink }}>{label}</Txt>
                  {now ? <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: v2.color.accentSoft }}><Txt v="caption" weight={600} style={{ color: "#8a5a00" }}>{t("v2.nowStep")}</Txt></View> : null}
                </Line>
              );
            })}
          </Group>
        ) : null}

        <Group title={t("review.sent")}>
          <Row
            first
            icon="store"
            title={m.displayName}
            sub={`${[m.area, m.governorate].filter(Boolean).join("، ")} - ${m.identityDocument === "commercial_registry" ? t("review.registry") : m.identityDocument === "national_id" ? t("review.nationalId") : t("review.noDoc")}`}
            end={<Pressable onPress={() => push("/edit-shop")} hitSlop={8}><Txt v="label" weight={600} style={{ color: v2.color.primary }}>{t("review.edit")}</Txt></Pressable>}
            minHeight={64}
          />
        </Group>
      </ScrollView>

      <View style={{ padding: 16, paddingBottom: 16 + insets.bottom, gap: 8, backgroundColor: v2.color.card, ...shadow.sheet }}>
        <Txt v="caption" color="ink-muted" align="center">{t("review.meanwhile")}</Txt>
        <Button label={t("review.cta")} onPress={() => replace("/prices")} full />
        <Button kind="ghost" label={t("review.check")} icon="refresh" onPress={check} loading={refreshing} full />
      </View>
    </Screen>
  );
}
