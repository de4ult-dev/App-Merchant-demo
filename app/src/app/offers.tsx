import { useInfiniteQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { market } from "../api/endpoints";
import { useBrands } from "../api/hooks";
import { openPostChat } from "../features/market/actions";
import { OfferListCard } from "../features/market/PostCard";
import { colors, radius, shadow } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Chip, Screen, Segmented, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

type Kind = "all" | "sale" | "wanted";

/** Screen 20 · Open offers: the market's posts without the chat, filterable by type and brand. */
export default function Offers() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<Kind>("all");
  const [brand, setBrand] = useState<string | undefined>();
  const brands = useBrands();
  const q = useInfiniteQuery({
    queryKey: ["market", "offers", kind, brand],
    queryFn: ({ pageParam }) => market.list({ type: kind, brand, page: pageParam, limit: 20 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  const posts = q.data?.pages.flatMap((p) => p.posts) ?? [];
  const total = q.data?.pages[0]?.total;

  return (
    <Screen>
      <AppBar title={t("offers.title")} sub={total !== undefined ? t("offers.sub", { n: total }) : undefined} />
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16 }}>
        <Segmented<Kind> value={kind} onChange={setKind} options={[{ value: "all", label: t("offers.all") }, { value: "sale", label: t("postType.sale") }, { value: "wanted", label: t("postType.wanted") }]} />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ backgroundColor: colors.surface, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
          <Chip label={t("offers.allBrands")} on={!brand} onPress={() => setBrand(undefined)} />
          {(brands.data ?? []).map((b) => <Chip key={b} label={b} on={brand === b} onPress={() => setBrand(b)} />)}
        </ScrollView>
      </View>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        onEndReached={() => q.hasNextPage && q.fetchNextPage()}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : <StateView kind="empty" title={t("offers.none")} />}
        renderItem={({ item }) => (
          <OfferListCard
            post={item}
            onContact={() => openPostChat(item.id)}
            onClose={() => router.push({ pathname: "/close/[id]", params: { id: item.id } })}
          />
        )}
      />
      <Pressable
        onPress={() => router.push({ pathname: "/post/new", params: { type: kind === "wanted" ? "wanted" : "sale" } })}
        style={{ position: "absolute", bottom: insets.bottom + 24, end: 16, height: 52, paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", gap: 8, ...shadow.pop }}
      >
        <Icon name="plus" color="on-accent" />
        <Txt v="label" weight={600} color="on-accent">{t("offers.post")}</Txt>
      </Pressable>
    </Screen>
  );
}
