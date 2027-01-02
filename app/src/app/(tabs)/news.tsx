import { useInfiniteQuery } from "@tanstack/react-query";
import { push } from "../../lib/nav";
import { useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useTranslation } from "react-i18next";

import { news } from "../../api/endpoints";
import type { NewsCategory, NewsItem } from "../../api/types";
import { DayDivider } from "../../features/chat/Bubble";
import { Wallpaper } from "../../features/chat/Wallpaper";
import { NewsPost } from "../../features/news/ui";
import { dateDMY, isToday, isYesterday } from "../../lib/format";
import { dark } from "../../theme/dark";
import { StateView } from "../../ui/kit";
import { Chip, ScreenHeader } from "../../ui/layout";
import { usePull } from "../../lib/usePull";

type Cat = NewsCategory | "all";
const CATS: Cat[] = ["all", "releases", "market", "rules", "tips"];

/** News as a channel: the distributor's posts on the chat wallpaper, newest first, by category. */
export default function News() {
  const { t } = useTranslation();
  const [cat, setCat] = useState<Cat>("all");
  const q = useInfiniteQuery({
    queryKey: ["news", cat],
    queryFn: ({ pageParam }) => news.list({ category: cat, before: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.announcements[last.announcements.length - 1]?.id : undefined),
  });
  const pull = usePull(q.refetch);
  const items = q.data?.pages.flatMap((p) => p.announcements) ?? [];

  const dayOf = (n: NewsItem) => {
    const at = n.publishedAt ?? n.createdAt;
    return isToday(at) ? t("common.today") : isYesterday(at) ? t("common.yesterday") : dateDMY(at);
  };

  return (
    <View style={{ flex: 1, backgroundColor: dark.page }}>
      <ScreenHeader title={t("news.title")} sub={t("news.sub")}>
        {CATS.map((c) => <Chip key={c} label={t(`news.${c}`)} on={cat === c} onPress={() => setCat(c)} />)}
      </ScreenHeader>
      <View style={{ flex: 1 }}>
        <Wallpaper />
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ paddingBottom: 20 }}
          refreshControl={<RefreshControl {...pull} />}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          ListFooterComponent={q.isFetchingNextPage ? <StateView kind="loading" /> : undefined}
          ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : <StateView kind="empty" title={t("news.none")} />}
          renderItem={({ item, index }) => (
            <>
              {index === 0 || dayOf(items[index - 1]) !== dayOf(item) ? <DayDivider label={dayOf(item)} /> : null}
              <NewsPost item={item} onPress={() => push({ pathname: "/news/[id]", params: { id: item.id } })} />
            </>
          )}
        />
      </View>
    </View>
  );
}
