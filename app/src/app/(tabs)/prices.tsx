import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { prices } from "../../api/endpoints";
import { useBrands, useTodayDeltas, useUnreadCounts } from "../../api/hooks";
import { clock, ltr } from "../../lib/format";
import { colors, radius } from "../../theme";
import { Icon } from "../../ui/Icon";
import { Card, Chip, IconButton, PriceRow, StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

/** Screen 01 · Today's prices (direction A: navy header with today's stats). */
export default function Prices() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [brand, setBrand] = useState<string | undefined>();
  const list = useQuery({ queryKey: ["prices", "list", brand], queryFn: () => prices.list({ brand, limit: 50 }) });
  const summary = useQuery({ queryKey: ["prices", "summary"], queryFn: prices.summary });
  const deltas = useTodayDeltas();
  const brands = useBrands();
  const unread = useUnreadCounts();

  const refresh = () => Promise.all([list.refetch(), summary.refetch(), deltas.refetch()]);

  const rows = list.data?.prices ?? [];
  /*
   * The three counters describe the rows under the current filter, read from the same map the
   * row badge reads. The header used to show market-wide totals while the list showed one brand,
   * so "7 changed" sat above a screen where only some rows carried a move.
   */
  const moves = { changed: 0, up: 0, down: 0 };
  for (const row of rows) {
    const delta = deltas.data?.get(row.phoneModel.id)?.delta ?? 0;
    if (delta > 0) { moves.up += 1; moves.changed += 1; } else if (delta < 0) { moves.down += 1; moves.changed += 1; }
  }

  const header = (
    <View>
      <View style={{ backgroundColor: colors.primary, paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16, borderBottomLeftRadius: radius.header, borderBottomRightRadius: radius.header, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Txt v="hero" color="on-primary">{t("prices.title")}</Txt>
            {summary.data?.lastUpdatedAt ? <Txt v="caption" color="on-primary-muted">{t("prices.updated", { t: clock(summary.data.lastUpdatedAt) })}</Txt> : null}
          </View>
          <IconButton name="bell" color="on-primary" label={t("notifications.title")} badge={unread.data?.all} onPress={() => router.push("/notifications")} />
        </View>
        <Pressable onPress={() => router.push("/search")} style={{ height: 44, borderRadius: radius.pill, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 }}>
          <Icon name="search" size={20} color="ink-muted" />
          <Txt v="body" color="ink-subtle">{t("prices.search")}</Txt>
        </Pressable>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Stat label={t("prices.changed")} value={moves.changed} onPress={() => router.push("/changes")} />
          <Stat label={t("prices.up")} value={moves.up} tone="up" onPress={() => router.push({ pathname: "/changes", params: { direction: "up" } })} />
          <Stat label={t("prices.down")} value={moves.down} tone="down" onPress={() => router.push({ pathname: "/changes", params: { direction: "down" } })} />
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
        <Chip label={t("prices.all")} on={!brand} onPress={() => setBrand(undefined)} />
        {(brands.data ?? []).map((b) => <Chip key={b} label={b} on={brand === b} onPress={() => setBrand(b)} />)}
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors["surface-page"] }}>
      <FlashList
        data={rows}
        keyExtractor={(r) => r.phoneModel.id}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => { refresh(); }} />}
        ListEmptyComponent={list.isLoading ? <StateView kind="loading" /> : list.isError ? <StateView kind="error" body={errorText(list.error, t("common.network"))} onRetry={refresh} /> : <StateView kind="empty" />}
        renderItem={({ item, index }) => {
          const change = deltas.data?.get(item.phoneModel.id);
          const storages = [...new Set(item.variants.map((v) => v.storageGb).filter(Boolean))].sort((a, b) => a! - b!);
          return (
            <View style={{ marginHorizontal: 16 }}>
              <Card style={{ borderRadius: 0, borderTopLeftRadius: index === 0 ? radius.lg : 0, borderTopRightRadius: index === 0 ? radius.lg : 0, borderBottomLeftRadius: index === rows.length - 1 ? radius.lg : 0, borderBottomRightRadius: index === rows.length - 1 ? radius.lg : 0 }}>
                <PriceRow
                  model={`${item.phoneModel.brand === "Apple" ? "" : item.phoneModel.brand + " "}${item.phoneModel.model}`}
                  meta={storages.length ? ltr(`${storages.join(" / ")} GB`) : t("prices.noPrice")}
                  price={item.lowestSellingPrice}
                  delta={change?.delta ?? 0}
                  colour={item.phoneModel.colours[0]}
                  last={index === rows.length - 1}
                  onPress={() => router.push({ pathname: "/phone/[id]", params: { id: item.phoneModel.id } })}
                />
              </Card>
            </View>
          );
        }}
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
}

/** A real network failure says so; anything else shows what the server said. */
function errorText(error: unknown, network: string) {
  if (!error || (error instanceof ApiError && error.status === 0)) return network;
  return (error as Error).message || network;
}

function Stat({ label, value, tone, onPress }: { label: string; value?: number; tone?: "up" | "down"; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1, backgroundColor: colors["primary-tile"], borderRadius: radius.md, padding: 10, gap: 2 }}>
      <Txt v="caption" color="on-primary-muted">{label}</Txt>
      <Txt v="stat" color={tone === "up" ? "price-up-inverse" : tone === "down" ? "price-down-inverse" : "on-primary"} ltr>{value ?? "—"}</Txt>
    </Pressable>
  );
}
