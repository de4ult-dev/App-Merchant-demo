import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { push } from "../../lib/nav";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { following, prices } from "../../api/endpoints";
import type { MarketPrice } from "../../api/types";
import { useBrands } from "../../api/hooks";
import { clock, ltr } from "../../lib/format";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

/**
 * Screen 01 · Today's prices, to the V2 frame and his rule.
 *
 * Only the admin's prices are phones' prices here: a model the platform has not priced reads as
 * unpriced, and a trader's number never stands in for it. The move under a price comes from the
 * platform's own price history, so it only appears when there is an admin price to compare with.
 *
 * The frame groups the list: what he follows first, then everything else, with a grey label over
 * each group. Rows are 70dp inside one white block divided by hairlines, not separate cards.
 */
export default function Prices() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as "ar" | "en";
  const insets = useSafeAreaInsets();
  const [brand, setBrand] = useState<string | undefined>();
  const list = useQuery({ queryKey: ["prices", "list", brand], queryFn: () => prices.list({ brand, limit: 50 }) });
  const summary = useQuery({ queryKey: ["prices", "summary"], queryFn: prices.summary });
  const brands = useBrands();
  // The star and the first group are what he follows: the same list the follow screen reads.
  const follows = useQuery({ queryKey: ["following"], queryFn: following.list });
  const followedIds = new Set((follows.data?.models ?? []).map((row) => row.phoneModel.id));

  const refresh = () => {
    void Promise.all([list.refetch(), summary.refetch(), follows.refetch()]);
  };

  const rows = list.data?.prices ?? [];
  const followed = rows.filter((row) => followedIds.has(row.phoneModel.id));
  const rest = rows.filter((row) => !followedIds.has(row.phoneModel.id));
  const sections: { key: string; label: string; rows: MarketPrice[] }[] = [];
  if (followed.length) sections.push({ key: "followed", label: t("prices.followedSection"), rows: followed });
  if (rest.length) sections.push({ key: "all", label: t("prices.allSection"), rows: rest });

  // One flat list of labels and rows keeps the list virtualised while it looks grouped.
  const items: ({ kind: "label"; label: string; key: string } | { kind: "row"; row: MarketPrice; last: boolean; key: string })[] = [];
  for (const section of sections) {
    items.push({ kind: "label", label: section.label, key: `l-${section.key}` });
    section.rows.forEach((row, index) => {
      items.push({ kind: "row", row, last: index === section.rows.length - 1, key: row.phoneModel.id });
    });
  }

  const titleBlock = (
    <View style={{ flex: 1 }}>
      <Txt v="title" weight={600} color="on-primary" align="start">{t("prices.title")}</Txt>
      {summary.data?.lastUpdatedAt ? (
        <Txt v="caption" color="on-primary-muted" align="start">{t("prices.updated", { t: clock(summary.data.lastUpdatedAt) })}</Txt>
      ) : null}
    </View>
  );
  const searchButton = (
    <Pressable
      onPress={() => push("/search")}
      accessibilityRole="button"
      accessibilityLabel={t("prices.search")}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: v2.color.primaryTile }}
    >
      <Icon name="search" size={20} tint="#ffffff" strokeWidth={v2.icon.stroke} />
    </Pressable>
  );

  const header = (
    <View style={{ backgroundColor: v2.color.primary, paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: 14, gap: 12 }}>
      {/* The title reads from the start of the language and the round search button sits at its
          end. The order is written out rather than inherited: a right-to-left ancestor is not
          something this row can rely on. */}
      <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", gap: 12 }}>
        {lang === "ar" ? (
          <>
            {searchButton}
            {titleBlock}
          </>
        ) : (
          <>
            {titleBlock}
            {searchButton}
          </>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: "row", direction: lang === "ar" ? "rtl" : "ltr" }}>
        <Chip label={t("prices.all")} on={!brand} onPress={() => setBrand(undefined)} />
        {(brands.data ?? []).map((b) => <Chip key={b} label={b} on={brand === b} onPress={() => setBrand(b)} />)}
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: v2.color.page }}>
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={refresh} />}
        ListEmptyComponent={
          list.isLoading ? <StateView kind="loading" /> : list.isError ? <StateView kind="error" body={errorText(list.error, t("common.network"))} onRetry={refresh} /> : <StateView kind="empty" />
        }
        renderItem={({ item }) =>
          item.kind === "label" ? (
            <View style={{ paddingHorizontal: 18, paddingTop: 16, paddingBottom: 6 }}>
              <Txt v="caption" weight={500} style={{ color: v2.color.muted }}>{item.label}</Txt>
            </View>
          ) : (
            <PriceCard row={item.row} lang={lang} followed={followedIds.has(item.row.phoneModel.id)} />
          )
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
}

/**
 * One model: the name keeps the width it needs, the price sits in its own column on the far side.
 * The name never shrinks to make room for the number - it wraps to a second line instead.
 */
function PriceCard({ row, lang, followed }: { row: MarketPrice; lang: "ar" | "en"; followed: boolean }) {
  const { t } = useTranslation();
  const storages = [...new Set(row.variants.map((v) => v.storageGb).filter(Boolean))].sort((a, b) => a! - b!);
  const price = row.lowestSellingPrice;
  const previous = row.previousPrice ?? null;
  const delta = price !== null && previous !== null ? price - previous : 0;
  const down = delta < 0;

  // Written out per language rather than left to an inherited direction: the price column sits at
  // the end of the reading order, the name and its star at the start.
  const rtl = lang === "ar";
  const priceBlock = (
    <View style={{ width: 108, flexShrink: 0, alignItems: rtl ? "flex-start" : "flex-end", gap: 3 }}>
      {price !== null ? (
        <>
          <View style={{ flexDirection: "row", direction: "ltr", alignItems: "baseline", gap: 3 }}>
            {(rtl ? ["ج.م", price.toLocaleString("en-US")] : [price.toLocaleString("en-US"), "EGP"]).map((part, index) => (
              <Txt key={index} v={index === (rtl ? 1 : 0) ? "price-row" : "caption"} ltr style={index === (rtl ? 1 : 0) ? undefined : { color: v2.color.ink }}>
                {part}
              </Txt>
            ))}
          </View>
          {delta !== 0 ? (
            <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", gap: 5 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 2,
                  paddingHorizontal: 6,
                  height: 19,
                  borderRadius: 6,
                  backgroundColor: down ? v2.color.downSoft : v2.color.dangerSoft,
                }}
              >
                <Txt v="caption" weight={500} style={{ color: down ? v2.color.downInk : v2.color.danger, fontSize: 11, lineHeight: 16 }}>
                  {`${Math.abs(delta).toLocaleString("en-US")} ${down ? "↓" : "↑"}`}
                </Txt>
              </View>
              <Txt v="caption" style={{ color: v2.color.subtle, fontSize: 11, textDecorationLine: "line-through" }}>
                {previous!.toLocaleString("en-US")}-
              </Txt>
            </View>
          ) : null}
        </>
      ) : (
        <Txt v="caption" style={{ color: v2.color.subtle }}>{t("prices.noPrice")}</Txt>
      )}
    </View>
  );

  const nameBlock = (
    <View style={{ flex: 1, minWidth: 0, gap: 1, alignItems: rtl ? "flex-end" : "flex-start" }}>
      <View style={{ flexDirection: rtl ? "row" : "row", alignItems: "center", gap: 4, maxWidth: "100%" }}>
        <Txt v="label" weight={600} ltr numberOfLines={2} style={{ flexShrink: 1 }}>{`${row.phoneModel.brand} ${row.phoneModel.model}`}</Txt>
        {followed ? <Icon name="star" size={14} tint={v2.color.accent} strokeWidth={v2.icon.stroke} filled /> : null}
      </View>
      <Txt v="caption" style={{ color: v2.color.subtle }}>{storages.length ? ltr(`${storages.join(" / ")} GB`) : ""}</Txt>
    </View>
  );

  return (
    <Pressable
      onPress={() => push({ pathname: "/phone/[id]", params: { id: row.phoneModel.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${row.phoneModel.brand} ${row.phoneModel.model}`}
      style={{
        height: 70,
        backgroundColor: v2.color.card,
        flexDirection: "row",
        direction: "ltr",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 18,
        borderBottomWidth: 1,
        borderBottomColor: v2.color.borderStrong,
      }}
    >
      {rtl ? priceBlock : nameBlock}
      {rtl ? nameBlock : priceBlock}
    </Pressable>
  );
}

/** A real network failure says so; anything else shows what the server said. */
function errorText(error: unknown, network: string) {
  if (!error || (error instanceof ApiError && error.status === 0)) return network;
  return (error as Error).message || network;
}

/** The frame's chips: white when chosen, the tile navy when not, both on the header. */
function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{
        height: 34,
        paddingHorizontal: 14,
        justifyContent: "center",
        borderRadius: v2.radius.pill,
        backgroundColor: on ? v2.color.card : v2.color.primaryTile,
      }}
    >
      <Txt v="caption" weight={500} style={{ color: on ? v2.color.ink : v2.color.card }}>{label}</Txt>
    </Pressable>
  );
}
