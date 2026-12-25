import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { back, push } from "../lib/nav";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { phoneModels, prices } from "../api/endpoints";
import type { PhoneModel } from "../api/types";
import { money, specValue } from "../lib/format";
import { useLang } from "../state/settings";
import { v2 } from "../theme/v2";
import { Icon } from "../ui/Icon";
import { Screen, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

/** The frame's own colours: page, hairline, the price chip, the pill a difference sits in. */
const PAGE = "#f5f7fa";
const HAIR = "#d5dce5";
const CHIP = "#f2a51a";
const CHIP_INK = "#1f1300";
const LABEL = "#4f5d70";
const SUB = "#919aa6";
const INK = "#0f1b2d";
const GLYPH = "#14325c";

/** The seven rows the frame compares, in its order. Values are Latin in both languages. */
function compareValues(m: PhoneModel): Record<string, string | null> {
  const s = m.specs;
  return {
    storage: s.storageOptionsGb.length ? `${s.storageOptionsGb.join(" / ")}GB` : null,
    screen: specValue(s.screen, "en"),
    battery: s.batteryMah ? `${s.batteryMah} mAh` : null,
    camera: specValue(s.mainCamera, "en"),
    chipset: s.chipset,
    ram: s.ramGb ? `${s.ramGb} GB` : null,
    released: m.releaseYear ? String(m.releaseYear) : null,
  };
}

/** The phone the frame draws at the top of each column: an outline with the notch at its top. */
function PhoneGlyph() {
  return (
    <View style={{ width: 45, height: 64, borderRadius: 9, borderWidth: 1.6, borderColor: GLYPH, alignItems: "center", paddingTop: 7 }}>
      <View style={{ width: 13, height: 3, borderRadius: 2, backgroundColor: GLYPH }} />
    </View>
  );
}

/**
 * Screen 07 · Compare two phones: the two models side by side over one table, every row whose two
 * values differ sitting in a pill so the difference is what the eye lands on. Two at most - the
 * selection never grows to a third column.
 */
export default function Compare() {
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const insets = useSafeAreaInsets();
  const { ids = "" } = useLocalSearchParams<{ ids?: string }>();
  const list = ids.split(",").filter(Boolean).slice(0, 2);

  const cmp = useQuery({ queryKey: ["compare", list], queryFn: () => phoneModels.compare(list), enabled: list.length >= 2 });
  const single = useQuery({ queryKey: ["phone-model", list[0]], queryFn: () => phoneModels.get(list[0]), enabled: list.length === 1 });
  const priceQ = useQuery({
    queryKey: ["compare-prices", list],
    queryFn: () => Promise.all(list.map((id) => prices.forModel(id).then((r) => r.lowestSellingPrice).catch(() => null))),
  });

  const found: PhoneModel[] = cmp.data?.phoneModels ?? (single.data ? [single.data.phoneModel] : []);
  // The columns follow the order the phones were picked in, not the order the answer lists them.
  const models = list.map((id) => found.find((m) => m.id === id)).filter((m): m is PhoneModel => !!m);
  const priceOf = (id: string) => priceQ.data?.[list.indexOf(id)] ?? null;
  // Tapping a column picks that phone again; the empty slot opens the same picker.
  const pick = (without?: string) =>
    push({ pathname: "/search", params: { pick: "compare", ids: list.filter((x) => x !== without).join(",") } });

  const rows = [
    { label: t("compare.storage"), key: "storage" },
    { label: t("phone.screen"), key: "screen" },
    { label: t("phone.battery"), key: "battery" },
    { label: t("compare.mainCamera"), key: "camera" },
    { label: t("phone.chipset"), key: "chipset" },
    { label: t("phone.ram"), key: "ram" },
    { label: t("phone.release"), key: "released" },
  ];
  const values = models.map(compareValues);

  return (
    <Screen bg="surface-page">
      <View style={{ flex: 1, backgroundColor: PAGE }}>
        {/* Back, then the screen's name over the rule it follows: the differing row is the marked one. */}
        <View style={{ backgroundColor: v2.color.card, paddingTop: insets.top + 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: HAIR }}>
          <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 12 }}>
            <Pressable onPress={() => back()} accessibilityRole="button" accessibilityLabel={t("common.back")} style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="chevron-start" size={22} tint={INK} />
            </Pressable>
            {/* The name sits against the back chevron in whichever direction the language reads, so the
                alignment is written per language instead of inherited from the row's direction. */}
            <View style={{ flex: 1 }}>
              <Txt weight={700} style={{ color: INK, fontSize: 17.5, lineHeight: 22, textAlign: rtl ? "right" : "left" }}>{t("compare.title")}</Txt>
              <Txt style={{ color: SUB, fontSize: 13, lineHeight: 18, textAlign: rtl ? "right" : "left" }}>{t("compare.subtitle")}</Txt>
            </View>
          </View>
        </View>

        {cmp.isLoading || single.isLoading ? <StateView kind="loading" /> : null}
        {cmp.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => cmp.refetch()} /> : null}

        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}>
          {/* Two columns, level whether or not the second phone is picked yet. */}
          <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", gap: 10 }}>
            {models.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => pick(m.id)}
                accessibilityRole="button"
                accessibilityLabel={`${t("compare.change")} ${m.brand} ${m.model}`}
                style={{ flex: 1, minHeight: 165, backgroundColor: v2.color.card, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 8, alignItems: "center", gap: 10 }}
              >
                <PhoneGlyph />
                <View style={{ flex: 1, alignSelf: "stretch", justifyContent: "center" }}>
                  <Txt weight={700} ltr numberOfLines={2} style={{ color: INK, fontSize: 13.5, lineHeight: 19, textAlign: "center" }}>{`${m.brand} ${m.model}`}</Txt>
                </View>
                <View style={{ backgroundColor: CHIP, borderRadius: 8, paddingHorizontal: 10, height: 26, justifyContent: "center" }}>
                  <Txt weight={700} ltr style={{ color: CHIP_INK, fontSize: 13 }}>{priceOf(m.id) == null ? "—" : money(priceOf(m.id) as number)}</Txt>
                </View>
              </Pressable>
            ))}
            {models.length < 2 ? (
              <Pressable
                onPress={() => pick()}
                accessibilityRole="button"
                accessibilityLabel={t("compare.pick")}
                style={{ flex: 1, minHeight: 165, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed", borderColor: HAIR, alignItems: "center", justifyContent: "center", gap: 8, padding: 12 }}
              >
                <Icon name="plus" size={20} tint={v2.color.primary} />
                <Txt weight={600} style={{ color: v2.color.primary, fontSize: 12.5, lineHeight: 18, textAlign: "center" }}>{t("compare.pick")}</Txt>
              </Pressable>
            ) : null}
          </View>

          {models.length >= 2 ? (
            <View style={{ backgroundColor: v2.color.card, borderRadius: 16, paddingHorizontal: 12, marginTop: 12 }}>
              {rows.map((row, i) => {
                const pair = values.map((v) => v[row.key] ?? "—");
                const differs = new Set(pair).size > 1;
                return (
                  <View key={row.key} style={{ paddingVertical: 10, gap: 6, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: HAIR }}>
                    <Txt style={{ color: LABEL, fontSize: 12, lineHeight: 17, textAlign: "center" }}>{row.label}</Txt>
                    {/* No shading on any row: the two values simply stand next to each other, and an equals
                        sign between them is the only mark, shown on the rows where the two phones agree. */}
                    <View style={{ position: "relative" }}>
                      <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", gap: 10 }}>
                        {pair.map((v, j) => (
                          <View key={j} style={{ flex: 1, minWidth: 0, minHeight: 26, justifyContent: "center", alignItems: "center" }}>
                            <Txt weight={700} ltr numberOfLines={2} style={{ color: INK, fontSize: 13, lineHeight: 18, textAlign: "center" }}>{v}</Txt>
                          </View>
                        ))}
                      </View>
                      {!differs ? (
                        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
                          <Txt weight={700} style={{ color: SUB, fontSize: 15, lineHeight: 18 }}>=</Txt>
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Screen>
  );
}
