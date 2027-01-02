import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push, dismissTo, back } from "../lib/nav";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";

import { following, prices } from "../api/endpoints";
import { useBrands, useTodayDeltas } from "../api/hooks";
import { useShareQueue } from "../features/market/actions";
import { money } from "../lib/format";
import { useRecent } from "../state/recent";
import { useIsRTL } from "../state/settings";
import { colors, radius } from "../theme";
import { fontFamily } from "../theme/type";
import { Icon } from "../ui/Icon";
import { Button, Card, PriceRow, Screen, StateView } from "../ui/kit";
import { Chip, useBottomSpace } from "../ui/layout";
import { Txt } from "../ui/Txt";

/**
 * Search. Also used to pick a phone for compare (03):
 * /search?pick=compare&ids=<already chosen> sends the choice back to /compare,
 * /search?pick=follow follows the phone and goes back to /following (25).
 */
export default function Search() {
  const bottom = useBottomSpace(16);
  const { t } = useTranslation();
  const rtl = useIsRTL();
  const params = useLocalSearchParams<{ pick?: string; ids?: string }>();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);

  const res = useQuery({ queryKey: ["prices", "search", q], queryFn: () => prices.list({ q, limit: 30 }), enabled: q.length > 0 });
  const deltas = useTodayDeltas();
  const rows = res.data?.prices ?? [];
  const brands = useBrands();
  const recent = useRecent();
  useEffect(() => {
    useRecent.getState().load();
  }, []);

  function open(id: string) {
    if (q) useRecent.getState().add(q);
    if (params.pick === "share") {
      const r = rows.find((x) => x.phoneModel.id === id);
      if (r) useShareQueue.getState().set(`${r.phoneModel.brand} ${r.phoneModel.model} · ${t("prices.title")}: ${money(r.lowestSellingPrice)} ${t("common.currency")}`);
      back();
    } else if (params.pick === "compare") {
      const ids = [...(params.ids ?? "").split(",").filter(Boolean), id].slice(0, 3);
      dismissTo({ pathname: "/compare", params: { ids: ids.join(",") } });
    } else if (params.pick === "follow") {
      following.followModel(id).catch(() => undefined).finally(() => back());
    } else push({ pathname: "/phone/[id]", params: { id } });
  }

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 8 }}>
        <Pressable onPress={() => back()} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Icon name="back" />
        </Pressable>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.focus, paddingHorizontal: 12 }}>
          <Icon name="search" size={20} color="ink-muted" />
          <TextInput
            autoFocus
            value={text}
            onChangeText={setText}
            placeholder={t("search.ph")}
            placeholderTextColor={colors["ink-subtle"]}
            returnKeyType="search"
            style={[{ flex: 1, fontFamily: fontFamily[400], fontSize: 16, color: colors.ink, textAlign: rtl ? "right" : "left" }, Platform.OS === "web" && ({ outlineStyle: "none" } as object)]}
          />
          {text ? (
            <Pressable onPress={() => setText("")} style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors["surface-sunken"], alignItems: "center", justifyContent: "center" }}>
              <Icon name="x" size={14} color="ink-muted" />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView style={{ backgroundColor: colors["surface-page"] }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: bottom }} keyboardShouldPersistTaps="handled">
        {!q ? (
          <View style={{ gap: 16 }}>
            {recent.list.length ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Txt v="caption" weight={600} color="ink-muted">{t("search.recent")}</Txt>
                  <Pressable onPress={() => recent.clear()} hitSlop={8}><Txt v="caption" weight={600} color="primary">{t("search.clear")}</Txt></Pressable>
                </View>
                <Card>
                  {recent.list.map((r, i) => (
                    <Pressable key={r} onPress={() => setText(r)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, height: 48, borderBottomWidth: i === recent.list.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
                      <Icon name="clock" size={18} color="ink-subtle" />
                      <Txt v="body" style={{ flex: 1 }} numberOfLines={1}>{r}</Txt>
                    </Pressable>
                  ))}
                </Card>
              </View>
            ) : null}
            {brands.data?.length ? (
              <View style={{ gap: 8 }}>
                <Txt v="caption" weight={600} color="ink-muted">{t("search.brands")}</Txt>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {brands.data.map((b) => <Chip key={b} ltr label={b} onPress={() => setText(b)} />)}
                </View>
              </View>
            ) : null}
            <Txt v="body-sm" color="ink-muted" align="center">{t("search.hint")}</Txt>
          </View>
        ) : null}
        {q && res.isLoading ? <StateView kind="loading" /> : null}
        {res.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => res.refetch()} /> : null}
        {q && res.data ? (
          <>
            <Txt v="caption" weight={600} color="ink-muted">{rows.length ? t("search.results", { n: rows.length }) : t("search.none")}</Txt>
            {rows.length ? (
              <Card>
                {rows.map((r, i) => (
                  <PriceRow
                    key={r.phoneModel.id}
                    model={`${r.phoneModel.brand} ${r.phoneModel.model}`}
                    // The search list is a list of phones: the name, in full, and nothing else.
                    // The price and the change belong to the phone's own page.
                    nameOnly
                    price={r.lowestSellingPrice}
                    delta={deltas.data?.get(r.phoneModel.id)?.delta ?? 0}
                    colour={r.phoneModel.colours[0]}
                    last={i === rows.length - 1}
                    onPress={() => open(r.phoneModel.id)}
                  />
                ))}
              </Card>
            ) : null}
            {!params.pick ? (
              <View style={{ alignItems: "center", gap: 4, padding: 16, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors["border-strong"] }}>
                <Txt v="label" weight={600} align="center">{t("search.missTitle")}</Txt>
                <Txt v="caption" color="ink-muted" align="center">{t("search.missSub")}</Txt>
                <View style={{ marginTop: 8 }}><Button kind="secondary" size="sm" label={t("search.missCta")} onPress={() => push({ pathname: "/post/new", params: { type: "wanted", q } })} /></View>
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
