import { useInfiniteQuery } from "@tanstack/react-query";
import { push } from "../../lib/nav";
import { useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useTranslation } from "react-i18next";

import { news } from "../../api/endpoints";
import type { NewsCategory } from "../../api/types";
import { NewsCard } from "../../features/news/ui";
import { colors } from "../../theme";
import { StateView } from "../../ui/kit";
import { NavyChip, NavyHeader } from "../../ui/v2";

type Cat = NewsCategory | "all";
const CATS: Cat[] = ["all", "releases", "market", "rules", "tips"];

/** Screen 08 · News: the distributor's announcements, newest first, filtered by category. */
export default function News() {
  const { t } = useTranslation();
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
      <NavyHeader title={t("news.title")} sub={t("news.sub")}>
        {CATS.map((c) => <NavyChip key={c} label={t(`news.${c}`)} on={cat === c} onPress={() => setCat(c)} />)}
      </NavyHeader>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24, gap: 12 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        ListFooterComponent={q.isFetchingNextPage ? <StateView kind="loading" /> : undefined}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : <StateView kind="empty" title={t("news.none")} />}
        renderItem={({ item, index }) => (
          <NewsCard item={item} hero={index === 0} onPress={() => push({ pathname: "/news/[id]", params: { id: item.id } })} />
        )}
      />
    </View>
  );
}
