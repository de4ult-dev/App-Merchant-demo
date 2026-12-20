import { useInfiniteQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { push } from "../lib/nav";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { market } from "../api/endpoints";
import type { MarketPost } from "../api/types";
import { PostTag, postFacts } from "../features/market/PostCard";
import { ago, money } from "../lib/format";
import { useLang } from "../state/settings";
import { colors, radius, shadow } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Button, Screen, Segmented, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

type Tab = "open" | "closed";

/** Screen 24 · My offers: my market posts, active and closed, with views and chats. */
export default function MyOffers() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("open");
  // The backend returns open and closed together (newest first), with counts for the tabs.
  const q = useInfiniteQuery({
    queryKey: ["market", "mine"],
    queryFn: ({ pageParam }) => market.mine({ page: pageParam, limit: 50 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  useFocusEffect(
    useCallback(() => {
      q.refetch();
    }, [q.refetch]), // eslint-disable-line react-hooks/exhaustive-deps
  );
  const all = q.data?.pages.flatMap((p) => p.posts) ?? [];
  const counts = q.data?.pages[0]?.counts;
  const posts = all.filter((p) => p.status === tab);

  return (
    <Screen>
      <AppBar title={t("myOffers.title")} />
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16, paddingBottom: 12 }}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "open", label: t("myOffers.active"), count: counts?.open },
            { value: "closed", label: t("myOffers.closed"), count: counts?.closed },
          ]}
        />
      </View>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        ListEmptyComponent={
          q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : (
            <StateView kind="empty" title={tab === "open" ? t("myOffers.noneActive") : t("myOffers.noneClosed")} />
          )
        }
        ListFooterComponent={tab === "open" && posts.length ? (
          <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 4, paddingTop: 4 }}>
            <Icon name="info" size={18} color="ink-muted" />
            <Txt v="caption" color="ink-muted" style={{ flex: 1 }}>{t("myOffers.note")}</Txt>
          </View>
        ) : undefined}
        renderItem={({ item }) => <MineCard post={item} />}
      />
      <Pressable
        onPress={() => push({ pathname: "/post/new", params: { type: "sale" } })}
        style={{ position: "absolute", bottom: insets.bottom + 24, end: 16, height: 52, paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", gap: 8, ...shadow.pop }}
      >
        <Icon name="plus" color="on-accent" />
        <Txt v="label" weight={600} color="on-accent">{t("offers.post")}</Txt>
      </Pressable>
    </Screen>
  );
}

function MineCard({ post }: { post: MarketPost }) {
  const { t } = useTranslation();
  const lang = useLang();
  const open = post.status === "open";
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, gap: 8, ...shadow.card, opacity: open ? 1 : 0.85 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <PostTag post={post} />
        <Txt v="title" ltr style={{ flex: 1, fontSize: 17, lineHeight: 24 }} numberOfLines={1}>{`${post.brand} ${post.model}`}</Txt>
        <Txt v="caption" color="ink-muted">{ago(post.createdAt, lang)}</Txt>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <Txt v="caption" color="ink-muted" style={{ flex: 1 }}>{postFacts(post, lang, t)}</Txt>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
          <Txt v="caption" color="ink-muted">{post.type === "sale" ? t("market.each") : t("market.upTo")}</Txt>
          <Txt v="price-row" ltr>{money(post.price)}</Txt>
          <Txt v="caption" color="ink-muted">{t("common.currency")}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <Icon name="eye" size={16} color="ink-muted" />
          <Txt v="caption" color="ink-muted">{t("myOffers.views", { n: post.views })}</Txt>
          <Txt v="caption" color="ink-subtle">·</Txt>
          <Icon name="chat" size={16} color="ink-muted" />
          <Txt v="caption" color="ink-muted">{post.type === "sale" ? t("myOffers.chats", { n: post.chatCount }) : t("myOffers.replies", { n: post.chatCount })}</Txt>
        </View>
        {open ? (
          <>
            <Button kind="secondary" size="sm" label={t("myOffers.edit")} onPress={() => push({ pathname: "/post/new", params: { edit: post.id } })} />
            <Button kind="secondary" size="sm" label={t("myOffers.close")} onPress={() => push({ pathname: "/close/[id]", params: { id: post.id } })} />
          </>
        ) : (
          <Txt v="caption" color="ink-muted">{post.outcome === "sold" ? t("myOffers.soldUnits", { n: post.outcomeUnits ?? post.quantity }) : t("myOffers.notSold")}</Txt>
        )}
      </View>
    </View>
  );
}
