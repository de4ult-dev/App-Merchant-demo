import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { push } from "../../lib/nav";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { following, prices } from "../../api/endpoints";
import type { MarketPrice } from "../../api/types";
import { useBrands } from "../../api/hooks";
import { clock, ltr, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { PriceChange, StateView } from "../../ui/kit";
import { Chip, Line, RoundButton, ScreenHeader, StatTile } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { Press } from "../../ui/Press";
import { usePull } from "../../lib/usePull";

/** Which rows the list shows: everything, only the risers, only the fallers. */
type Move = "all" | "up" | "down";

/**
 * Today's prices.
 *
 * Only the admin's prices are phones' prices here: a model the platform has not priced reads as
 * unpriced, and a trader's number never stands in for it. The move beside a price is the admin's
 * own change recorded today, and the counters count exactly the rows that carry one.
 *
 * The phones he follows come first as cards to swipe through, then the whole list.
 */
export default function Prices() {
  const { t } = useTranslation();
  const rtl = useLang() === "ar";
  const [brand, setBrand] = useState<string | undefined>();
  const [move, setMove] = useState<Move>("all");
  const list = useQuery({ queryKey: ["prices", "list", brand], queryFn: () => prices.list({ brand, limit: 50 }) });
  const summary = useQuery({ queryKey: ["prices", "summary"], queryFn: prices.summary });
  const brands = useBrands();
  // Same followed list as the following screen.
  const follows = useQuery({ queryKey: ["following"], queryFn: following.list });
  const followedIds = new Set((follows.data?.models ?? []).map((row) => row.phoneModel.id));

  const refresh = () => Promise.all([list.refetch(), summary.refetch(), follows.refetch()]);
  const pull = usePull(refresh);

  const all = list.data?.prices ?? [];
  const ups = all.filter((row) => todayDelta(row) > 0);
  const downs = all.filter((row) => todayDelta(row) < 0);
  const rows = move === "up" ? ups : move === "down" ? downs : all;
  const followed = all.filter((row) => followedIds.has(row.phoneModel.id));

  return (
    <View style={{ flex: 1, backgroundColor: v2.color.page }}>
      <ScreenHeader
        title={t("prices.title")}
        sub={summary.data?.lastUpdatedAt ? t("prices.updated", { t: clock(summary.data.lastUpdatedAt) }) : undefined}
        end={<RoundButton icon="search" label={t("prices.search")} onPress={() => push("/search")} />}
      >
        <Chip label={t("news.all")} on={!brand} onPress={() => setBrand(undefined)} />
        {(brands.data ?? []).map((b) => <Chip key={b} ltr label={b} on={brand === b} onPress={() => setBrand(b)} />)}
      </ScreenHeader>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.phoneModel.id}
        refreshControl={<RefreshControl tintColor={v2.color.primary} {...pull} />}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingTop: 4, paddingBottom: 6 }}>
            {/* The day in three numbers, and the filter over the list at the same time. */}
            <Line gap={10} style={{ paddingHorizontal: 16 }}>
              <StatTile value={String(all.length)} label={t("prices.all")} on={move === "all"} onPress={() => setMove("all")} />
              <StatTile icon="arrow-up" tint={v2.color.up} value={String(ups.length)} label={t("prices.up")} on={move === "up"} onPress={() => setMove(move === "up" ? "all" : "up")} />
              <StatTile icon="arrow-down" tint={v2.color.down} value={String(downs.length)} label={t("prices.down")} on={move === "down"} onPress={() => setMove(move === "down" ? "all" : "down")} />
            </Line>
            {followed.length && move === "all" ? (
              <View style={{ gap: 8 }}>
                <ListLabel text={t("prices.followedSection")} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, flexDirection: "row", direction: rtl ? "rtl" : "ltr" }}>
                  {followed.map((row) => <FollowedCard key={row.phoneModel.id} row={row} />)}
                </ScrollView>
              </View>
            ) : null}
            {rows.length ? <ListLabel text={t("prices.allSection")} /> : null}
          </View>
        }
        ListEmptyComponent={
          list.isLoading ? <StateView kind="loading" /> : list.isError ? <StateView kind="error" body={errorText(list.error, t("common.network"))} onRetry={() => { void refresh(); }} /> : <StateView kind="empty" title={move === "all" ? undefined : t("changes.none")} />
        }
        renderItem={({ item }) => <ModelRow row={item} followed={followedIds.has(item.phoneModel.id)} />}
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
}

function ListLabel({ text }: { text: string }) {
  return <Txt v="label" weight={600} style={{ paddingHorizontal: 16 }}>{text}</Txt>;
}

/**
 * Today's move on one model: the admin's own price change, and only when it was recorded today.
 * What the traders did is not this screen's business - a model with no admin price has no move to
 * show, whatever the market did.
 */
function todayDelta(row: MarketPrice) {
  if (row.lowestSellingPrice === null || row.previousPrice === null || row.previousPrice === undefined || !row.changedAt) return 0;
  const at = new Date(row.changedAt);
  const now = new Date();
  if (at.getFullYear() !== now.getFullYear() || at.getMonth() !== now.getMonth() || at.getDate() !== now.getDate()) return 0;
  return row.lowestSellingPrice - row.previousPrice;
}

const nameOf = (row: MarketPrice) => `${row.phoneModel.brand} ${row.phoneModel.model}`;
const openModel = (row: MarketPrice) => push({ pathname: "/phone/[id]", params: { id: row.phoneModel.id } });

/** A phone he follows: name, today's price, and the move. */
function FollowedCard({ row }: { row: MarketPrice }) {
  const { t } = useTranslation();
  const delta = todayDelta(row);
  return (
    <Press onPress={() => openModel(row)} accessibilityRole="button" accessibilityLabel={nameOf(row)} style={({ pressed }) => ({ width: 158, borderRadius: v2.radius.card, backgroundColor: pressed ? v2.color.sunken : v2.color.card, padding: 14, gap: 8 })}>
      <View style={{ gap: 0 }}>
        <Txt v="caption" ltr align="start" style={{ color: v2.color.muted }}>{row.phoneModel.brand}</Txt>
        <Txt v="label" weight={600} ltr align="start" numberOfLines={1}>{row.phoneModel.model}</Txt>
      </View>
      {row.lowestSellingPrice !== null ? <Txt v="price" ltr align="start" style={{ color: v2.color.accent, fontSize: 21, lineHeight: 27 }}>{money(row.lowestSellingPrice)}</Txt> : <Txt v="caption" style={{ color: v2.color.subtle }}>{t("prices.noPrice")}</Txt>}
      <Line gap={0} style={{ minHeight: 24 }}>{delta ? <PriceChange delta={delta} size="sm" /> : <Txt v="caption" style={{ color: v2.color.subtle }}>{t("prices.steady")}</Txt>}</Line>
    </Press>
  );
}

/** One model in the list: the name and storages, then the price with today's move under it. */
function ModelRow({ row, followed }: { row: MarketPrice; followed: boolean }) {
  const { t } = useTranslation();
  const rtl = useLang() === "ar";
  const delta = todayDelta(row);
  const storages = [...new Set(row.variants.map((v) => v.storageGb).filter(Boolean))].sort((a, b) => a! - b!);
  return (
    <Press onPress={() => openModel(row)} accessibilityRole="button" accessibilityLabel={nameOf(row)} style={({ pressed }) => ({ backgroundColor: pressed ? v2.color.sunken : "transparent" })}>
      <Line gap={12} style={{ minHeight: 72, marginHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: v2.color.border }}>
        <View style={{ flex: 1, minWidth: 0, gap: 1, alignItems: "flex-start" }}>
          <Line gap={6} style={{ maxWidth: "100%" }}>
            <Txt v="label" weight={600} ltr numberOfLines={2} style={{ flexShrink: 1, fontSize: 16, lineHeight: 23 }}>{nameOf(row)}</Txt>
            {followed ? <Icon name="star" size={14} tint={v2.color.accent} filled /> : null}
          </Line>
          {storages.length ? <Txt v="caption" style={{ color: v2.color.subtle }}>{ltr(`${storages.join(" / ")} GB`)}</Txt> : null}
        </View>
        {row.lowestSellingPrice !== null ? (
          <View style={{ flexShrink: 0, alignItems: "flex-end", gap: 4 }}>
            {/* The number, then its currency, in the order the language reads them. */}
            <View style={{ flexDirection: rtl ? "row-reverse" : "row", direction: "ltr", alignItems: "baseline", gap: 4 }}>
              <Txt v="price-row" ltr style={{ fontSize: 18, lineHeight: 24 }}>{money(row.lowestSellingPrice)}</Txt>
              <Txt v="caption" style={{ color: v2.color.subtle }}>{t("common.currency")}</Txt>
            </View>
            <PriceChange delta={delta} size="sm" />
          </View>
        ) : (
          <Txt v="caption" style={{ color: v2.color.subtle }}>{t("prices.noPrice")}</Txt>
        )}
      </Line>
    </Press>
  );
}

/** A real network failure says so; anything else shows what the server said. */
function errorText(error: unknown, network: string) {
  if (!error || (error instanceof ApiError && error.status === 0)) return network;
  return (error as Error).message || network;
}
