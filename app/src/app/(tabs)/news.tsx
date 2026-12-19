import { useInfiniteQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { news } from "../../api/endpoints";
import type { NewsCategory } from "../../api/types";
import { NewsCard } from "../../features/news/ui";
import { colors, radius } from "../../theme";
import { Chip, StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

type Cat = NewsCategory | "all";
const CATS: Cat[] = ["all", "releases", "market", "rules", "tips"];

/** Screen 08 · News: the distributor's announcements, newest first, filtered by category. */
export default function News() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [cat, setCat] = useState<Cat>("all");
  const q = useInfiniteQuery({
    queryKey: ["news", cat],
    queryFn: ({ pageParam }) => news.list({ category: cat, before: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.announcements[last.announcements.length - 1]?.id : undefined),
  });
  const items = q.data?.pages.flatMap((p) => p.announcements) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors["surface-page"] }}>
      <View style={{ backgroundColor: colors.primary, paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 20, borderBottomLeftRadius: radius.header, borderBottomRightRadius: radius.header }}>
        <Txt v="caption" color="on-primary-muted">{t("news.sub")}</Txt>
        <Txt v="hero" color="on-primary">{t("news.title")}</Txt>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
          {CATS.map((c) => <Chip key={c} label={t(`news.${c}`)} on={cat === c} onPress={() => setCat(c)} />)}
        </ScrollView>
      </View>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        ListFooterComponent={q.isFetchingNextPage ? <StateView kind="loading" /> : undefined}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : <StateView kind="empty" title={t("news.none")} />}
        renderItem={({ item, index }) => (
          <NewsCard item={item} hero={index === 0} onPress={() => router.push({ pathname: "/news/[id]", params: { id: item.id } })} />
        )}
      />
    </View>
  );
}
