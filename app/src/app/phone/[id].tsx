import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push } from "../../lib/nav";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { following, market, prices } from "../../api/endpoints";
import { useTodayDeltas } from "../../api/hooks";
import { specRows } from "../../features/specs";
import { colourHex, colourName } from "../../lib/colours";
import { ltr, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { v2 } from "../../theme/v2";
import { AppBar, Button, IconButton, PriceChange, Screen, StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";
import { Group, LightChip, Line, PricePill, Row } from "../../ui/v2";

/**
 * Screen 06 · Phone page, V2. Today's price is the amber card at the top - the platform's price for
 * the variant he picked, how it moved today and a bar per day of the last two weeks. Under it the
 * offers on this model that are in the room right now, then the specs, then compare and follow.
 */
export default function PhoneDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["prices", "model", id], queryFn: () => prices.forModel(id) });
  const history = useQuery({ queryKey: ["prices", "history", id], queryFn: () => prices.history(id, 14) });
  const follows = useQuery({ queryKey: ["following"], queryFn: following.list });
  const deltas = useTodayDeltas();
  const [pickedStorage, setStorage] = useState<number | null>(null);
  const [pickedColour, setColour] = useState<string | null>(null);

  const model = q.data?.phoneModel;
  // The room's open offers on this model: the same list the offers screen filters to.
  const offers = useQuery({
    queryKey: ["market", "for-model", id],
    queryFn: () => market.list({ type: "all", status: "open", q: model!.model, limit: 20 }),
    enabled: !!model,
  });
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
  const delta = deltas.data?.get(id)?.delta ?? 0;
  const title = `${model.brand} ${model.model}`;
  // Only offers on this very model: the text search also matches neighbours ("A55" in "A55s").
  const roomOffers = (offers.data?.posts ?? []).filter((p) => !p.phoneModelId || p.phoneModelId === id);

  // Oldest day first, so the bars read in time from the reading edge; the newest is drawn darker.
  const days = [...(history.data?.series ?? [])].reverse().slice(-10);
  const lows = days.map((d) => d.low);
  const min = lows.length ? Math.min(...lows) : 0;
  const max = lows.length ? Math.max(...lows) : 0;
  const barHeight = (v: number) => (max === min ? 22 : 10 + ((v - min) / (max - min)) * 26);

  return (
    <Screen bg="surface-page">
      <AppBar
        title={title}
        right={
          <View style={{ flexDirection: "row" }}>
            <IconButton name="share" label="share" onPress={() => Share.share({ message: `${title}: ${money(price)} ${t("common.currency")}` })} />
          </View>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {/* Today's price: the amber card. */}
        <View style={{ backgroundColor: v2.color.accent, borderRadius: 16, marginHorizontal: 16, marginTop: 14, padding: 16, gap: 2 }}>
          <Txt v="label" weight={500} style={{ color: v2.color.onAccent }}>{t("v2.todayPrice")}</Txt>
          {price !== null && price !== undefined ? (
            <View style={{ flexDirection: "row", direction: "ltr", alignItems: "baseline", gap: 6, alignSelf: rtl ? "flex-end" : "flex-start" }}>
              {rtl ? <Txt v="label" weight={700} style={{ color: v2.color.onAccent }}>{t("common.currency")}</Txt> : null}
              <Txt v="price-lg" ltr style={{ color: v2.color.onAccent, fontSize: 32, lineHeight: 40 }}>{money(price)}</Txt>
              {rtl ? null : <Txt v="label" weight={700} style={{ color: v2.color.onAccent }}>{t("common.currency")}</Txt>}
            </View>
          ) : (
            <Txt v="title" weight={600} style={{ color: v2.color.onAccent }}>{t("v2.unpriced")}</Txt>
          )}
          <Line gap={8}>
            <PriceChange delta={delta} size="sm" />
            {days.length > 1 ? <Txt v="caption" style={{ color: v2.color.onAccent }}>{t("v2.sinceWeek")}</Txt> : null}
          </Line>
          {days.length > 1 ? (
            <Line gap={5} align="flex-end" style={{ height: 40, marginTop: 8 }}>
              {days.map((d, i) => (
                <View key={d.date} style={{ flex: 1, height: barHeight(d.low), borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: i === days.length - 1 ? v2.color.onAccent : "rgba(31,19,0,0.22)" }} />
              ))}
            </Line>
          ) : null}
        </View>

        {/* The variant he is looking at. */}
        {model.specs.storageOptionsGb.length > 1 || model.colours.length > 1 ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 10 }}>
            {model.specs.storageOptionsGb.length > 1 ? (
              <Line gap={8} style={{ flexWrap: "wrap" }}>
                {model.specs.storageOptionsGb.map((s) => <LightChip key={s} ltr label={`${s} GB`} on={storage === s} onPress={() => setStorage(s)} />)}
              </Line>
            ) : null}
            {model.colours.length > 1 ? (
              <Line gap={10} style={{ flexWrap: "wrap" }}>
                {model.colours.map((c) => (
                  <Pressable key={c} accessibilityLabel={colourName(c, lang)} onPress={() => setColour(c)} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: colour === c ? v2.color.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
                    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colourHex(c), borderWidth: 1, borderColor: v2.color.border }} />
                  </Pressable>
                ))}
                <Txt v="caption" style={{ color: v2.color.muted }}>{colourName(colour, lang)}</Txt>
              </Line>
            ) : null}
          </View>
        ) : null}

        {/* What the room has on this model right now. */}
        <Group
          title={t("v2.inRoom")}
          style={{ marginTop: 4 }}
        >
          {roomOffers.length === 0 ? (
            <Txt v="caption" style={{ color: v2.color.muted, padding: 16 }}>{offers.isLoading ? "…" : t("v2.noOffersModel")}</Txt>
          ) : (
            roomOffers.slice(0, 3).map((p, i) => (
              <Row
                key={p.id}
                first={i === 0}
                onPress={() => push({ pathname: "/offers", params: { q: model.model, label: title } })}
                chevron={false}
                title={<Txt v="label" weight={600} numberOfLines={1}>{p.isMine ? t("chat.yourOffer") : p.seller?.displayName ?? t("market.merchant")}</Txt>}
                sub={[p.storage ? ltr(p.storage) : null, p.colour ? colourName(p.colour, lang) : null, p.condition ? t(`condition.${p.condition}`) : null, t(`postType.${p.type}`)].filter(Boolean).join("  ")}
                end={<PricePill value={p.price} size="sm" />}
              />
            ))
          )}
          {roomOffers.length > 3 ? (
            <Row title={<Txt v="label" weight={600} style={{ color: v2.color.primary }}>{t("v2.seeAll")}</Txt>} onPress={() => push({ pathname: "/offers", params: { q: model.model, label: title } })} />
          ) : null}
        </Group>

        <Group title={t("phone.specs")}>
          {specRows(model, t).map(([k, v], i) => (
            <Line key={k} gap={12} style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: v2.color.border }}>
              <Txt v="body-sm" style={{ width: 110, color: v2.color.muted }}>{k}</Txt>
              <Txt v="body-sm" weight={600} style={{ flex: 1 }}>{v}</Txt>
            </Line>
          ))}
        </Group>
      </ScrollView>
      <Line gap={10} style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: v2.color.card, borderTopWidth: 1, borderTopColor: v2.color.border }}>
        <View style={{ flex: 1 }}><Button kind="secondary" icon="compare" label={t("phone.compare")} onPress={() => push({ pathname: "/compare", params: { ids: id } })} full /></View>
        <View style={{ flex: 1.2 }}>
          <Button
            icon="bell"
            kind={isFollowing ? "secondary" : "primary"}
            label={isFollowing ? t("v2.followingPrice") : t("v2.followPrice")}
            loading={toggleFollow.isPending}
            onPress={() => toggleFollow.mutate()}
            full
          />
        </View>
      </Line>
    </Screen>
  );
}
