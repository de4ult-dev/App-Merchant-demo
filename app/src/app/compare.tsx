import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { back, push } from "../lib/nav";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { phoneModels, prices } from "../api/endpoints";
import type { PhoneModel } from "../api/types";
import { specRows } from "../features/specs";
import { money } from "../lib/format";
import { useLang } from "../state/settings";
import { colors, radius } from "../theme";
import { Icon } from "../ui/Icon";
import { Card, PhoneThumb, Screen, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { v2 } from "../theme/v2";
import { PricePill, Toggle } from "../ui/layout";

/**
 * Compare two phones. "Change" or "Add" opens search in pick mode.
 *
 * The table is the frame's: the two values simply stand next to each other with no band behind
 * either of them, and a small equals sign between them is the only mark, shown on the rows where
 * the two phones agree. Two at most - the selection never grows to a third column.
 */
export default function Compare() {
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const insets = useSafeAreaInsets();
  const { ids = "" } = useLocalSearchParams<{ ids?: string }>();
  const list = ids.split(",").filter(Boolean).slice(0, 2);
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
      {/* Back, then the screen's name over the rule it follows: the matching row is the marked one.
          The alignment is written per language rather than inherited from the row's direction. */}
      <View style={{ backgroundColor: v2.color.card, paddingTop: insets.top + 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 12 }}>
          <Pressable onPress={() => back()} accessibilityRole="button" accessibilityLabel={t("common.back")} style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="chevron-start" size={22} tint={v2.color.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Txt weight={700} style={{ color: v2.color.ink, fontSize: 17.5, lineHeight: 22, textAlign: rtl ? "right" : "left" }}>{t("compare.title")}</Txt>
            <Txt style={{ color: v2.color.muted, fontSize: 13, lineHeight: 18, textAlign: rtl ? "right" : "left" }}>{t("compare.subtitle")}</Txt>
          </View>
        </View>
      </View>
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
              {priceQ.data?.[i] != null ? <PricePill value={priceQ.data[i]} /> : <Txt v="caption" color="ink-muted">{t("prices.unpricedToday")}</Txt>}
              <Pressable onPress={() => pickMore(m.id)}><Txt v="caption" weight={600} color="primary">{t("compare.change")}</Txt></Pressable>
            </Card>
          ))}
          {models.length < 2 ? (
            <Pressable onPress={() => pickMore()} style={{ flex: 1, minHeight: 150, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors["border-strong"], alignItems: "center", justifyContent: "center", gap: 6, padding: 12 }}>
              <Icon name="plus" color="primary" />
              <Txt v="caption" weight={600} color="primary" align="center">{t("compare.pick")}</Txt>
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
                    <View style={{ position: "relative" }}>
                      <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", gap: 8 }}>
                        {/* No band behind either value: they stand next to each other and the eye
                            compares them, which is what the frame asks for. */}
                        {r.values.map((v, j) => (
                          <View key={j} style={{ flex: 1, minWidth: 0, minHeight: 26, justifyContent: "center", alignItems: "center" }}>
                            <Txt v="body-sm" weight={700} ltr align="center" numberOfLines={2} style={{ color: v2.color.ink }}>{v}</Txt>
                          </View>
                        ))}
                      </View>
                      {/* The only mark on the table: an equals sign, on the rows that agree. */}
                      {!differs ? (
                        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
                          <Txt weight={700} style={{ color: v2.color.muted, fontSize: 15, lineHeight: 18 }}>=</Txt>
                        </View>
                      ) : null}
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
