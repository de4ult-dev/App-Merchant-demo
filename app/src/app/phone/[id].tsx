import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { back, push, replace } from "../../lib/nav";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { following, market, prices } from "../../api/endpoints";
import type { MarketPost, PhoneModel } from "../../api/types";
import { useTodayDeltas } from "../../api/hooks";

import { colourHex, colourName } from "../../lib/colours";
import { ltr, money, specValue } from "../../lib/format";
import { useLang } from "../../state/settings";
import { colors } from "../../theme";
import { v2 } from "../../theme/v2";
import { AppBar, Screen, StateView } from "../../ui/kit";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/** The frame's own colours: page, hairlines, the bars, the pill and the star. */
const PAGE = "#f5f7fa";
const HAIR = "#e6ebf1";
const HAIR_STRONG = "#d5dce5";
const BAR = "#d99a1f";
const BAR_DARK = "#8a5a06";
const PILL = "#fadba3";
const PILL_INK = "#388271";
const STAR = "#f2a51a";

/** Screen 06 · Phone page: pick storage and colour, see the price for that variant, specs, follow. */
export default function PhoneDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const lang = useLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["prices", "model", id], queryFn: () => prices.forModel(id) });
  const follows = useQuery({ queryKey: ["following"], queryFn: following.list });
  const deltas = useTodayDeltas();
  const hist = useQuery({ queryKey: ["prices", "history", id], queryFn: () => prices.history(id, 7) });
  const [pickedStorage, setStorage] = useState<number | null>(null);
  const [pickedColour, setColour] = useState<string | null>(null);

  const model = q.data?.phoneModel;
  const room = useQuery({ queryKey: ["market", "room", id], queryFn: () => market.list({ type: "sale", status: "open", q: model?.model, limit: 3 }), enabled: !!model });
  // Until the merchant picks, show the first storage and colour of the model.
  const storage = pickedStorage ?? model?.specs.storageOptionsGb[0] ?? null;
  const colour = pickedColour ?? model?.colours[0] ?? null;

  const isFollowing = !!follows.data?.models.some((m) => m.phoneModel.id === id);
  const toggleFollow = useMutation({
    mutationFn: () => (isFollowing ? following.unfollowModel(id) : following.followModel(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["following"] }),
  });

  if (q.isLoading) return <Screen bg="surface"><AppBar /><StateView kind="loading" /></Screen>;
  if (q.isError || !model) return <Screen bg="surface"><AppBar /><StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /></Screen>;

  const variant = q.data!.variants.find((v) => v.storageGb === storage && v.colour === colour)
    ?? q.data!.variants.find((v) => v.storageGb === storage)
    ?? null;
  const price = variant?.lowestSellingPrice ?? q.data!.lowestSellingPrice;
  const high = variant?.highestSellingPrice ?? q.data!.highestSellingPrice;
  const delta = deltas.data?.get(id)?.delta ?? 0;
  const title = `${model.brand} ${model.model}`;

  // The little chart and the «من أسبوع» pill both come from the market's own daily lows. Days the
  // market did not move keep the price they had, so the week reads as a flat run rather than gaps.
  const week: { label: string; value: number | null }[] = (() => {
    const byDate = new Map((hist.data?.series ?? []).map((d) => [d.date, d.low]));
    const out: { label: string; value: number | null }[] = [];
    const known = (hist.data?.series ?? []).map((d) => d.low);
    let carried: number | null = null;
    for (let i = 6; i >= 0; i -= 1) {
      const day = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = day.toISOString().slice(0, 10);
      const value: number | null = byDate.get(key) ?? carried;
      if (value !== null && value !== undefined) carried = value;
      out.push({ label: key, value: value ?? null });
    }
    // Days before the first snapshot take the earliest price the window knows, so the run starts
    // level instead of empty.
    const first = out.find((d) => d.value !== null)?.value ?? known[0] ?? null;
    return out.map((d) => ({ ...d, value: d.value ?? first }));
  })();
  const weekAgo = week[0]?.value ?? null;
  const weekDelta = weekAgo !== null && price !== null ? price - weekAgo : 0;
  const bars = week.map((d) => d.value).filter((v): v is number => v !== null);
  const barLow = bars.length ? Math.min(...bars) : 0;
  const barHigh = bars.length ? Math.max(...bars) : 0;
  const barHeight = (v: number | null) => {
    if (v === null || barHigh === barLow) return 18;
    return 10 + Math.round(((v - barLow) / (barHigh - barLow)) * 34);
  };
  const rtl = lang === "ar";

  return (
    <Screen bg="surface" top={false}>
      <View style={{ flex: 1, backgroundColor: PAGE }}>
        {/* The head: back, the model's name in Latin whatever the language, and the star that
            follows its price - the same state the button at the foot of the page sets. */}
        <View style={{ backgroundColor: v2.color.card, paddingTop: insets.top + 6, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: HAIR }}>
          <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", paddingHorizontal: 12, height: 44 }}>
            <Pressable onPress={() => back()} accessibilityRole="button" accessibilityLabel={t("common.back")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="back" size={22} tint={v2.color.ink} />
            </Pressable>
            <View style={{ flex: 1 }} />
            <Txt v="label" weight={700} ltr numberOfLines={1} style={{ color: v2.color.ink, fontSize: 16 }}>{title}</Txt>
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => toggleFollow.mutate()} accessibilityRole="button" accessibilityLabel={isFollowing ? t("phone.following") : t("phone.follow")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="star" size={22} tint={isFollowing ? STAR : v2.color.subtle} filled={isFollowing} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
          {/* Today's price, what it moved against last week, and the week itself in bars. */}
          <View style={{ margin: 16, marginBottom: 12, borderRadius: 16, backgroundColor: v2.color.accent, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 6 }}>
            <Txt v="caption" weight={600} style={{ color: v2.color.onAccent, fontSize: 13 }}>{t("market.todayPrice")}</Txt>
            <View style={{ direction: "ltr", flexDirection: "row", alignItems: "baseline", gap: 5, justifyContent: rtl ? "flex-end" : "flex-start" }}>
              <Txt v="price-lg" ltr style={{ color: v2.color.onAccent, fontSize: 34, lineHeight: 38 }}>{price === null ? "—" : money(price)}</Txt>
              <Txt v="caption" weight={700} style={{ color: v2.color.onAccent, fontSize: 14 }}>{t("common.currency")}</Txt>
            </View>
            <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 6, justifyContent: rtl ? "flex-end" : "flex-start" }}>
              {weekDelta !== 0 ? (
                <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 2, height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: PILL }}>
                  <Icon name={weekDelta < 0 ? "arrow-down" : "arrow-up"} size={12} tint={PILL_INK} />
                  <Txt v="caption" weight={700} ltr style={{ color: PILL_INK, fontSize: 12 }}>{money(Math.abs(weekDelta))}</Txt>
                </View>
              ) : null}
              <Txt v="caption" weight={600} style={{ color: v2.color.onAccent, fontSize: 12.5 }}>{weekDelta !== 0 ? t("phone.vsWeek") : t("phone.flatWeek")}</Txt>
            </View>
            {/* The week's bars: the newest is the dark one, and in Arabic the run reads right to left. */}
            <View style={{ direction: "ltr", flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: 6, height: 46 }}>
              {(rtl ? [...week].reverse() : week).map((d, i) => {
                const newest = rtl ? i === 0 : i === week.length - 1;
                return <View key={d.label} style={{ flex: 1, height: barHeight(d.value), borderRadius: 4, backgroundColor: newest ? BAR_DARK : BAR }} />;
              })}
            </View>
          </View>

          {/* Who is selling this phone in the room right now, read from the room's own offers. */}
          <View style={{ marginHorizontal: 16, marginBottom: 12, borderRadius: 16, backgroundColor: v2.color.card, borderWidth: 1, borderColor: HAIR, overflow: "hidden" }}>
            <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10 }}>
              <Txt v="label" weight={700} style={{ color: v2.color.ink, fontSize: 15 }}>{t("phone.inRoom")}</Txt>
              <Pressable onPress={() => push({ pathname: "/offers", params: { q: model.model, label: title } })} accessibilityRole="button" accessibilityLabel={t("phone.seeAll")}>
                <Txt v="caption" weight={600} style={{ color: v2.color.primary, fontSize: 13 }}>{t("phone.seeAll")}</Txt>
              </Pressable>
            </View>
            {(room.data?.posts ?? []).slice(0, 3).map((post, i, all) => (
              <Pressable
                key={post.id}
                onPress={() => push({ pathname: "/offers", params: { q: model.model, label: title } })}
                style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: i === 0 ? 1 : 0, borderBottomWidth: i < all.length - 1 ? 1 : 0, borderColor: HAIR }}
              >
                <View style={{ flex: 1, minWidth: 0, alignItems: rtl ? "flex-end" : "flex-start", gap: 2 }}>
                  <Txt v="label" weight={700} numberOfLines={1} style={{ color: v2.color.ink, fontSize: 14 }}>{post.isMine ? t("chat.yourOffer") : post.seller?.displayName ?? t("market.merchant")}</Txt>
                  <Txt v="caption" numberOfLines={1} style={{ color: v2.color.muted, fontSize: 12 }}>{variantLine(post, lang, t)}</Txt>
                </View>
                <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 8, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="caption" weight={700} ltr style={{ color: v2.color.onAccent, fontSize: 13 }}>{money(post.price)}</Txt>
                </View>
              </Pressable>
            ))}
            {(room.data?.posts ?? []).length === 0 ? (
              <Txt v="caption" style={{ color: v2.color.muted, fontSize: 12.5, paddingHorizontal: 14, paddingBottom: 14 }}>{t("phone.inRoomEmpty")}</Txt>
            ) : null}
          </View>

          {/* The specs, label over value, two to a row. */}
          <View style={{ marginHorizontal: 16, borderRadius: 16, backgroundColor: v2.color.card, borderWidth: 1, borderColor: HAIR, padding: 14, gap: 12 }}>
            <Txt v="label" weight={700} style={{ color: v2.color.ink, fontSize: 15, textAlign: rtl ? "right" : "left" }}>{t("phone.specs")}</Txt>
            <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
              {specGrid(model, lang, t).map((cell) => (
                <View key={cell.label} style={{ width: "50%", gap: 2, alignItems: rtl ? "flex-end" : "flex-start" }}>
                  <Txt v="caption" style={{ color: v2.color.muted, fontSize: 12 }}>{cell.label}</Txt>
                  <Txt v="label" weight={700} numberOfLines={2} style={{ color: v2.color.ink, fontSize: 13.5, textAlign: rtl ? "right" : "left" }}>{cell.value}</Txt>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>

        {/* Compare, and following the price - the two things this page is for. */}
        <View style={{ direction: "ltr", flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10), backgroundColor: v2.color.card, borderTopWidth: 1, borderTopColor: HAIR }}>
          <Pressable onPress={() => push({ pathname: "/compare", params: { ids: id } })} accessibilityRole="button" accessibilityLabel={t("phone.compare")} style={{ flex: 1, direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: HAIR_STRONG, backgroundColor: v2.color.card }}>
            <Icon name="compare" size={18} tint={v2.color.ink} />
            <Txt v="label" weight={700} style={{ color: v2.color.ink, fontSize: 15 }}>{t("phone.compare")}</Txt>
          </Pressable>
          <Pressable onPress={() => toggleFollow.mutate()} accessibilityRole="button" accessibilityLabel={isFollowing ? t("phone.following") : t("phone.follow")} style={{ flex: 1.1, direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, borderRadius: 14, backgroundColor: v2.color.primary }}>
            <Icon name={isFollowing ? "bell-off" : "bell"} size={18} color="on-primary" />
            <Txt v="label" weight={700} color="on-primary" style={{ fontSize: 15 }}>{isFollowing ? t("phone.following") : t("phone.follow")}</Txt>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

/** One line under the shop name in the room list: the variant, said the way a merchant says it. */
function variantLine(post: MarketPost, lang: "ar" | "en", t: (k: string) => string) {
  const bits = [
    post.storage ? ltr(post.storage) : null,
    post.colour ? colourName(post.colour, lang) : null,
    post.condition ? t(`condition.${post.condition}`) : null,
  ].filter(Boolean) as string[];
  return bits.join(" · ");
}

/**
 * The specs as the frame lays them out: six cells, label over value. Arabic keeps the unit before
 * the number, as the frame draws it - «mAh 5000», «MP 50», «GB 8».
 */
function specGrid(m: PhoneModel, lang: "ar" | "en", t: (k: string) => string) {
  const s = m.specs;
  const unit = (value: number, u: string) => (lang === "ar" ? `${u} ${value}` : `${value} ${u}`);
  const cells: { label: string; value: string | null }[] = [
    { label: t("phone.screen"), value: specValue(s.screen, lang) },
    { label: t("phone.battery"), value: s.batteryMah ? unit(s.batteryMah, "mAh") : null },
    { label: t("phone.camera"), value: specValue(s.mainCamera, lang) },
    { label: t("phone.chipset"), value: specValue(s.chipset, lang) },
    { label: t("phone.ram"), value: s.ramGb ? unit(s.ramGb, "GB") : null },
    { label: t("phone.release"), value: m.releaseYear ? String(m.releaseYear) : null },
  ];
  return cells.filter((c): c is { label: string; value: string } => !!c.value);
}
