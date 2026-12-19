import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { legal } from "../api/endpoints";
import { colors, radius, shadow } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Button, Card, Screen, SectionHeader } from "../ui/kit";
import { Txt } from "../ui/Txt";

/** Screen 29 · Market rules. Must be accepted once before writing in the market. */
export default function Rules() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["legal", "market-rules"], queryFn: legal.marketRules });
  const accept = useMutation({
    mutationFn: legal.acceptMarketRules,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["legal", "market-rules"] });
      router.back();
    },
  });
  const accepted = status.data?.accepted;
  const ok = ["ok1", "ok2", "ok3"];
  const no = ["no1", "no2", "no3", "no4", "no5"];
  return (
    <Screen>
      <AppBar title={t("rules.title")} onBack={accepted ? undefined : false} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <Txt v="body" color="ink-muted" style={{ marginHorizontal: 16, marginTop: 8 }}>{t("rules.intro")}</Txt>
        <SectionHeader title={t("rules.allowed")} />
        <Card style={{ marginHorizontal: 16, paddingVertical: 4 }}>
          {ok.map((k) => <Rule key={k} ok text={t(`rules.${k}`)} />)}
        </Card>
        <SectionHeader title={t("rules.notAllowed")} />
        <Card style={{ marginHorizontal: 16, paddingVertical: 4 }}>
          {no.map((k) => <Rule key={k} text={t(`rules.${k}`)} />)}
        </Card>
        <SectionHeader title={t("rules.penalties")} />
        <View style={{ flexDirection: "row", gap: 8, marginHorizontal: 16 }}>
          {["p1", "p2", "p3"].map((k, i) => (
            <View key={k} style={{ flex: 1, alignItems: "center", gap: 6, padding: 12, backgroundColor: colors.surface, borderRadius: radius.md, ...shadow.card }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors[i === 2 ? "danger-soft" : "surface-sunken"], alignItems: "center", justifyContent: "center" }}>
                <Txt v="label" weight={700} color={i === 2 ? "danger" : "ink"} ltr>{String(i + 1)}</Txt>
              </View>
              <Txt v="caption" align="center">{t(`rules.${k}`)}</Txt>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ padding: 16, backgroundColor: colors.surface, ...shadow.sheet }}>
        <Button label={accepted ? t("common.back") : t("rules.accept")} loading={accept.isPending} onPress={() => (accepted ? router.back() : accept.mutate())} full />
      </View>
    </Screen>
  );
}

function Rule({ ok, text }: { ok?: boolean; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors[ok ? "success-soft" : "danger-soft"], alignItems: "center", justifyContent: "center" }}>
        <Icon name={ok ? "check" : "x"} size={14} color={ok ? "success" : "danger"} strokeWidth={2.5} />
      </View>
      <Txt v="body-sm" style={{ flex: 1 }}>{text}</Txt>
    </View>
  );
}
