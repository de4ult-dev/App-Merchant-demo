import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push } from "../../lib/nav";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { following, prices } from "../../api/endpoints";
import { useTodayDeltas } from "../../api/hooks";
import { specRows } from "../../features/specs";
import { colourHex, colourName } from "../../lib/colours";
import { ltr, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { colors, shadow } from "../../theme";
import { AppBar, Button, Card, Chip, IconButton, PhoneThumb, PriceChange, Screen, SectionHeader, StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

/** Screen 02 · Phone details: pick storage and colour, see the price for that variant, specs, follow. */
export default function PhoneDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const lang = useLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["prices", "model", id], queryFn: () => prices.forModel(id) });
  const follows = useQuery({ queryKey: ["following"], queryFn: following.list });
  const deltas = useTodayDeltas();
  const [pickedStorage, setStorage] = useState<number | null>(null);
  const [pickedColour, setColour] = useState<string | null>(null);

  const model = q.data?.phoneModel;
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

  return (
    <Screen bg="surface">
      <AppBar
        title={t("phone.title")}
        right={
          <View style={{ flexDirection: "row" }}>
            <IconButton name="bell" color={isFollowing ? "primary" : "ink"} label={isFollowing ? t("phone.following") : t("phone.follow")} onPress={() => toggleFollow.mutate()} />
            <IconButton name="share" label="share" onPress={() => Share.share({ message: `${title}: ${money(price)} ${t("common.currency")}` })} />
          </View>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ alignItems: "center", paddingVertical: 16, gap: 8, backgroundColor: colors["surface-page"] }}>
          <PhoneThumb colour={colour} size={120} />
          <Txt v="title" ltr align="center">{title}</Txt>
        </View>

        <View style={{ padding: 16, gap: 6 }}>
          <Txt v="caption" color="ink-muted">{t("phone.lowest")}</Txt>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Txt v="price-lg" ltr>{money(price)}</Txt>
            <Txt v="body" color="ink-muted">{t("common.currency")}</Txt>
            <PriceChange delta={delta} />
          </View>
          {price !== null && high !== null && high !== price ? (
            <Txt v="caption" color="ink-muted">{t("phone.range", { lo: money(price), hi: money(high) })} · {t("phone.distributors", { n: variant?.distributorCount ?? q.data!.distributorCount })}</Txt>
          ) : null}
        </View>

        {model.specs.storageOptionsGb.length ? (
          <View style={{ paddingHorizontal: 16, gap: 8 }}>
            <Txt v="label" weight={600}>{t("phone.storage")}</Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {model.specs.storageOptionsGb.map((s) => <Chip key={s} label={ltr(`${s} GB`)} on={storage === s} onPress={() => setStorage(s)} />)}
            </View>
          </View>
        ) : null}

        {model.colours.length ? (
          <View style={{ padding: 16, gap: 8 }}>
            <Txt v="label" weight={600}>{t("phone.colour")}: <Txt v="label" color="ink-muted">{colourName(colour, lang)}</Txt></Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {model.colours.map((c) => (
                <Pressable key={c} accessibilityLabel={colourName(c, lang)} onPress={() => setColour(c)} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: colour === c ? colors.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
                  <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colourHex(c), borderWidth: 1, borderColor: colors.border }} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <SectionHeader title={t("phone.specs")} />
        <Card style={{ marginHorizontal: 16 }}>
          {specRows(model, t).map(([k, v], i, all) => (
            <View key={k} style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: i < all.length - 1 ? 1 : 0, borderBottomColor: colors.border, gap: 12 }}>
              <Txt v="body-sm" color="ink-muted" style={{ width: 110 }}>{k}</Txt>
              <Txt v="body-sm" style={{ flex: 1 }}>{v}</Txt>
            </View>
          ))}
        </Card>
      </ScrollView>
      {/* One set of two: same height, same radius, same padding, and one line each. The primary's
          label is the longer of the two, so it takes the larger share of the row rather than
          wrapping into a second line while "قارن" sits on one. */}
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.sheet }}>
        <View style={{ flex: 1 }}><Button kind="secondary" icon="compare" label={t("phone.compare")} onPress={() => push({ pathname: "/compare", params: { ids: id } })} full /></View>
        <View style={{ flex: 1.4 }}><Button label={t("phone.market")} onPress={() => push(model ? { pathname: "/offers", params: { q: model.model, label: `${model.brand} ${model.model}` } } : "/offers")} full /></View>
      </View>
    </Screen>
  );
}

