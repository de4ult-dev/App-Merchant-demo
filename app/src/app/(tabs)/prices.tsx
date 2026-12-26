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

/** Which rows the list shows: everything, everything that moved today, only the risers, only the fallers. */
type Move = "all" | "changed" | "up" | "down";

/**
 * Screen 01 · Today's prices, to the V2 frame and his rule.
 *
 * Only the admin's prices are phones' prices here: a model the platform has not priced reads as
 * unpriced, and a trader's number never stands in for it. The move under a price is the admin's own
 * change recorded today, and the three counters count exactly the rows that carry one, so a counter
 * and the pills under it can never disagree.
 *
 * The frame groups the list: what he follows first, then everything else, with a grey label over
 * each group. Rows are 70dp inside one white block divided by hairlines, not separate cards.
 */
export default function Prices() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as "ar" | "en";
  const rtl = lang === "ar";
  const insets = useSafeAreaInsets();
  const [brand, setBrand] = useState<string | undefined>();
  const [move, setMove] = useState<Move>("all");
  const list = useQuery({ queryKey: ["prices", "list", brand], queryFn: () => prices.list({ brand, limit: 50 }) });
  const summary = useQuery({ queryKey: ["prices", "summary"], queryFn: prices.summary });
  const brands = useBrands();
  // The star and the first group are what he follows: the same list the follow screen reads.
  const follows = useQuery({ queryKey: ["following"], queryFn: following.list });
  const followedIds = new Set((follows.data?.models ?? []).map((row) => row.phoneModel.id));

  const refresh = () => {
    void Promise.all([list.refetch(), summary.refetch(), follows.refetch()]);
  };

  const deltaOf = (row: MarketPrice) => todayDelta(row);

  // The counters count what the brand chip shows, never what the move filter shows, so tapping one
  // does not renumber the others out from under him.
  const allRows = list.data?.prices ?? [];
  const moves = { changed: 0, up: 0, down: 0 };
  for (const row of allRows) {
    const delta = deltaOf(row);
    if (delta > 0) { moves.up += 1; moves.changed += 1; } else if (delta < 0) { moves.down += 1; moves.changed += 1; }
  }

  const rows = allRows.filter((row) => {
    const delta = deltaOf(row);
    if (move === "changed") return delta !== 0;
    if (move === "up") return delta > 0;
    if (move === "down") return delta < 0;
    return true;
  });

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
    // The block hugs the reading edge by layout, not by text alignment: on Android an RTL paragraph
    // resolves "right" as left, which is how the title drifted to the middle on his phone while the
    // web build looked correct. A content-width column pinned to the edge cannot drift.
    <View style={{ flex: 1, alignItems: rtl ? "flex-end" : "flex-start" }}>
      <Txt v="title" weight={600} color="on-primary" align="start">{t("prices.title")}</Txt>
      <View style={{ flexDirection: "row", direction: rtl ? "rtl" : "ltr", alignItems: "center", gap: 8 }}>
        {summary.data?.lastUpdatedAt ? (
          <Txt v="caption" color="on-primary-muted">{t("prices.updated", { t: clock(summary.data.lastUpdatedAt) })}</Txt>
        ) : null}
        {/* The day's two moves beside the timestamp: a read-out here, not a control. The filters only
            become tappable once «اتغيّر» is on. */}
        <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", gap: 3 }}>
          <Icon name="arrow-up" size={12} tint={v2.color.accent} strokeWidth={3} />
          <Txt v="caption" weight={700} ltr style={{ color: v2.color.accent, fontSize: 12, lineHeight: 18 }}>{String(moves.up)}</Txt>
        </View>
        <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", gap: 3 }}>
          <Icon name="arrow-down" size={12} tint={v2.color.badgeInk} strokeWidth={3} />
          <Txt v="caption" weight={700} ltr style={{ color: v2.color.badgeInk, fontSize: 12, lineHeight: 18 }}>{String(moves.down)}</Txt>
        </View>
      </View>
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
        {rtl ? (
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

      {/* The day's two moves open the row as icon-only counters, then the chips: «اتغيّر» narrows to
          everything that moved, «كل الموبيلات» and the brands do what they always did. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: "row", direction: rtl ? "rtl" : "ltr" }}>
        {/* One white chip at a time: the row is a single choice. Choosing a brand drops «اتغيّر»,
            and choosing «اتغيّر» shows every brand that moved. */}
        <Chip label={t("prices.all")} on={!brand && move === "all"} onPress={() => { setBrand(undefined); setMove("all"); }} />
        <Chip label={t("prices.changed")} on={move !== "all"} onPress={() => { setBrand(undefined); setMove(move === "all" ? "changed" : "all"); }} />
        {(brands.data ?? []).map((b) => <Chip key={b} label={b} on={brand === b && move === "all"} onPress={() => { setBrand(b); setMove("all"); }} />)}
      </ScrollView>
    </View>
  );

  // While «اتغيّر» is the active chip the two arrows come back at the top of the list, and here they
  // are controls: one narrows to the risers or the fallers, tapping it again clears.
  const moveBar =
    move !== "all" ? (
      <View style={{ flexDirection: "row", direction: rtl ? "rtl" : "ltr", alignItems: "center", gap: 10, paddingHorizontal: 18, paddingTop: 12 }}>
        <MoveButton name="arrow-up" label={t("prices.up")} value={moves.up} tone="up" on={move === "up"} onPress={() => setMove(move === "up" ? "changed" : "up")} />
        <MoveButton name="arrow-down" label={t("prices.down")} value={moves.down} tone="down" on={move === "down"} onPress={() => setMove(move === "down" ? "changed" : "down")} />
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: v2.color.page }}>
      {/* The navy head stays put and only the list scrolls, so pulling to refresh shows the spinner
          under the head, over the prices, instead of dragging the head down with it. */}
      {header}
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        ListHeaderComponent={moveBar}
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
            <PriceCard row={item.row} lang={lang} followed={followedIds.has(item.row.phoneModel.id)} delta={deltaOf(item.row)} />
          )
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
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

/**
 * One model: the name keeps the width it needs, the price sits in its own column on the far side.
 * The name never shrinks to make room for the number - it wraps to a second line instead. Under the
 * price sits today's move and nothing else: the amount and an arrow, no struck-through old number.
 */
function PriceCard({ row, lang, followed, delta }: { row: MarketPrice; lang: "ar" | "en"; followed: boolean; delta: number }) {
  const { t } = useTranslation();
  const storages = [...new Set(row.variants.map((v) => v.storageGb).filter(Boolean))].sort((a, b) => a! - b!);
  const price = row.lowestSellingPrice;
  const down = delta < 0;

  // Written out per language rather than left to an inherited direction: the price column sits at
  // the end of the reading order, the name and its star at the start.
  const rtl = lang === "ar";
  // The arrow is drawn, not typed: a ↓ character in a line that mixes Arabic and a number renders
  // as whatever the font decides, and this app's font has no arrow glyph it can rely on.
  const arrow = <Icon name={down ? "arrow-down" : "arrow-up"} size={11} tint={down ? v2.color.downInk : v2.color.danger} strokeWidth={2.6} />;
  const amount = (
    <Txt v="caption" weight={600} ltr style={{ color: down ? v2.color.downInk : v2.color.danger, fontSize: 11, lineHeight: 16 }}>
      {Math.abs(delta).toLocaleString("en-US")}
    </Txt>
  );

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
            <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center" }}>
              <View
                style={{
                  flexDirection: "row",
                  direction: "ltr",
                  alignItems: "center",
                  gap: 3,
                  paddingHorizontal: 6,
                  height: 19,
                  borderRadius: 6,
                  backgroundColor: down ? v2.color.downSoft : v2.color.dangerSoft,
                }}
              >
                {rtl ? amount : arrow}
                {rtl ? arrow : amount}
              </View>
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
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" }}>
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
        borderBottomColor: v2.color.border,
      }}
    >
      {rtl ? priceBlock : nameBlock}
      {rtl ? nameBlock : priceBlock}
    </Pressable>
  );
}

/**
 * One of the two moves, inside the «اتغيّر» view: a wide button with the arrow, the word and the
 * count. Selected it fills navy; tapping it again goes back to everything that changed.
 */
function MoveButton({ name, label, value, tone, on, onPress }: { name: "arrow-up" | "arrow-down"; label: string; value: number; tone: "up" | "down"; on: boolean; onPress: () => void }) {
  const ink = tone === "up" ? "#b93815" : v2.color.downInk;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{
        flex: 1,
        height: 44,
        flexDirection: "row",
        direction: "ltr",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        borderRadius: v2.radius.input,
        backgroundColor: on ? v2.color.primary : v2.color.card,
        borderWidth: 1,
        borderColor: on ? v2.color.primary : v2.color.border,
      }}
    >
      <Icon name={name} size={16} tint={tone === "up" ? v2.color.accent : v2.color.badgeInk} strokeWidth={2.8} />
      <Txt v="label" weight={600} style={{ color: on ? v2.color.card : v2.color.ink }}>{label}</Txt>
      <Txt v="label" weight={700} ltr style={{ color: on ? (tone === "up" ? v2.color.accent : v2.color.badgeInk) : ink }}>{String(value)}</Txt>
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
