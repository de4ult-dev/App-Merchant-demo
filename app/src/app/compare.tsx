import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push } from "../lib/nav";
import { useState } from "react";
import { Pressable, ScrollView, Switch, View } from "react-native";
import { useTranslation } from "react-i18next";

import { phoneModels, prices } from "../api/endpoints";
import type { PhoneModel } from "../api/types";
import { specRows } from "../features/specs";
import { money } from "../lib/format";
import { colors, radius } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Card, PhoneThumb, Screen, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

/** Screen 03 · Compare two or three phones. "Change" or "Add" opens search in pick mode. */
export default function Compare() {
  const { t } = useTranslation();
  const { ids = "" } = useLocalSearchParams<{ ids?: string }>();
  const list = ids.split(",").filter(Boolean);
  const [onlyDiff, setOnlyDiff] = useState(false);

  const cmp = useQuery({ queryKey: ["compare", list], queryFn: () => phoneModels.compare(list), enabled: list.length >= 2 });
  const single = useQuery({ queryKey: ["phone-model", list[0]], queryFn: () => phoneModels.get(list[0]), enabled: list.length === 1 });
  const priceQ = useQuery({
    queryKey: ["compare-prices", list],
    queryFn: () => Promise.all(list.map((id) => prices.forModel(id).then((r) => r.lowestSellingPrice).catch(() => null))),
  });

  const models: PhoneModel[] = cmp.data?.phoneModels ?? (single.data ? [single.data.phoneModel] : []);
  const pickMore = (without?: string) =>
    push({ pathname: "/search", params: { pick: "compare", ids: list.filter((x) => x !== without).join(",") } });

  // Rows by spec label, each with one value per phone.
  const perModel = models.map((m) => Object.fromEntries(specRows(m, t)));
  const labels = [...new Set(perModel.flatMap((r) => Object.keys(r)))];
  const rows = labels
    .map((label) => ({ label, values: perModel.map((r) => r[label] ?? "—") }))
    .filter((r) => !onlyDiff || new Set(r.values).size > 1);

  return (
    <Screen bg="surface-page">
      <AppBar title={t("compare.title")} />
      {cmp.isLoading || single.isLoading ? <StateView kind="loading" /> : null}
      {cmp.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => cmp.refetch()} /> : null}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {models.map((m, i) => (
            <Card key={m.id} style={{ flex: 1, padding: 12, alignItems: "center", gap: 6 }}>
              <PhoneThumb colour={m.colours[0]} />
              <Txt v="label" weight={600} ltr align="center" numberOfLines={2}>{`${m.brand} ${m.model}`}</Txt>
              <Txt v="price-sm" ltr>{money(priceQ.data?.[i])} {t("common.currency")}</Txt>
              <Pressable onPress={() => pickMore(m.id)}><Txt v="caption" weight={600} color="primary">{t("compare.change")}</Txt></Pressable>
            </Card>
          ))}
          {models.length < 3 ? (
            <Pressable onPress={() => pickMore()} style={{ flex: 1, minHeight: 150, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors["border-strong"], alignItems: "center", justifyContent: "center", gap: 6, padding: 12 }}>
              <Icon name="plus" color="primary" />
              <Txt v="caption" weight={600} color="primary" align="center">{models.length < 2 ? t("compare.pick") : t("compare.add")}</Txt>
            </Pressable>
          ) : null}
        </View>

        {models.length >= 2 ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Txt v="label">{t("compare.onlyDiff")}</Txt>
              <Switch value={onlyDiff} onValueChange={setOnlyDiff} trackColor={{ true: colors.primary, false: colors["border-strong"] }} thumbColor={colors.surface} />
            </View>
            <Card>
              {rows.map((r, i) => {
                const differs = new Set(r.values).size > 1;
                return (
                  <View key={r.label} style={{ padding: 12, gap: 6, borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
                    <Txt v="caption" color="ink-muted">{r.label}</Txt>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {r.values.map((v, j) => (
                        <Txt key={j} v="body-sm" weight={differs ? 600 : 400} style={{ flex: 1 }}>{v}</Txt>
                      ))}
                    </View>
                  </View>
                );
              })}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
