import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push } from "../lib/nav";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { phoneModels, prices } from "../api/endpoints";
import type { PhoneModel } from "../api/types";
import { specRows } from "../features/specs";
import { money } from "../lib/format";
import { colors, radius } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Card, PhoneThumb, Screen, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { v2 } from "../theme/v2";
import { PricePill, Toggle } from "../ui/v2";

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
  // The price is compared like any other spec, and it stays put when the differences-only switch
  // is on: what a phone costs is the first thing anyone compares.
  const priceRow = {
    label: t("compare.price"),
    values: models.map((_m, i) => (priceQ.data?.[i] == null ? "—" : `${money(priceQ.data[i])} ${t("common.currency")}`)),
  };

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
              {/* The whole name, over as many lines as it needs: it is what the column is. The
                  name block takes the spare height, so a longer name does not push this card's
                  price below its neighbours'. */}
              <View style={{ flex: 1, alignSelf: "stretch", justifyContent: "center" }}>
                <Txt v="label" weight={600} ltr align="center" numberOfLines={3}>{`${m.brand} ${m.model}`}</Txt>
              </View>
              {priceQ.data?.[i] != null ? <PricePill value={priceQ.data[i]} /> : <Txt v="caption" color="ink-muted">{t("v2.unpriced")}</Txt>}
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
              <Toggle value={onlyDiff} onChange={setOnlyDiff} />
            </View>
            <Card>
              {[priceRow, ...rows].map((r, i, all) => {
                const differs = new Set(r.values).size > 1;
                return (
                  <View key={r.label} style={{ padding: 12, gap: 6, borderBottomWidth: i < all.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
                    {/* The spec name sits over the value columns, so it is centred on them:
                        two phones or three, the columns share the row evenly. The values
                        themselves keep their own alignment. */}
                    <Txt v="caption" color="ink-muted" align="center">{r.label}</Txt>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {/* V2: a value that differs between the phones sits on a soft navy band, so the
                          differences are found at a glance before anything is read. */}
                      {r.values.map((v, j) => (
                        <View key={j} style={{ flex: 1, borderRadius: 8, paddingVertical: 2, backgroundColor: differs ? v2.color.primarySoft : "transparent" }}>
                          <Txt v="body-sm" weight={600} align="center" style={{ color: differs ? v2.color.primary : v2.color.ink }}>{v}</Txt>
                        </View>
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
