import { useInfiniteQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { push } from "../lib/nav";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { market } from "../api/endpoints";
import type { MarketPost } from "../api/types";
import { colourName } from "../lib/colours";
import { ago, ltr, money } from "../lib/format";
import { useLang } from "../state/settings";
import { v2 } from "../theme/v2";
import { Icon } from "../ui/Icon";
import { AppBar, Screen, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { Line, TabStrip } from "../ui/layout";
import { usePull } from "../lib/usePull";

type Tab = "open" | "closed";

/** My offers: my market posts as tickets, active and closed, with views and chats. */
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
  const pull = usePull(q.refetch);
  useFocusEffect(
    useCallback(() => {
      q.refetch();
    }, [q.refetch]), // eslint-disable-line react-hooks/exhaustive-deps
  );
  const all = q.data?.pages.flatMap((p) => p.posts) ?? [];
  const counts = q.data?.pages[0]?.counts;
  const posts = all.filter((p) => p.status === tab);

  return (
    <Screen bg="surface-page">
      <AppBar
        title={t("myOffers.title")}
        right={
          <Pressable onPress={() => push({ pathname: "/post/new", params: { type: "sale" } })} accessibilityRole="button" style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: v2.color.primary, flexDirection: "row", alignItems: "center", gap: 4, marginEnd: 8 }}>
            <Icon name="plus" size={18} color="on-primary" />
            <Txt v="label" weight={600} color="on-primary">{t("offers.post")}</Txt>
          </Pressable>
        }
      />
      <TabStrip<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "open", label: t("myOffers.active"), count: counts?.open },
          { value: "closed", label: t("myOffers.closed"), count: counts?.closed },
        ]}
      />
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl {...pull} />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        ListEmptyComponent={
          q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : (
            <StateView kind="empty" title={tab === "open" ? t("myOffers.noneActive") : t("myOffers.noneClosed")} />
          )
        }
        ListFooterComponent={tab === "open" && posts.length ? (
          <Txt v="caption" align="center" style={{ color: v2.color.muted, paddingHorizontal: 24, paddingTop: 4 }}>{t("myOffers.note")}</Txt>
        ) : undefined}
        renderItem={({ item }) => <MineCard post={item} />}
      />
    </Screen>
  );
}

/**
 * My offer as a ticket: the phone and its facts on the dark half with what it drew (views,
 * chats), and the price on the amber stub with edit and close. A closed one goes muted and says how
 * it ended where the buttons were.
 */
function MineCard({ post }: { post: MarketPost }) {
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const open = post.status === "open";
  const facts = [
    post.storage ? ltr(post.storage) : null,
    post.colour ? colourName(post.colour, lang) : null,
    post.condition ? t(`condition.${post.condition}`) : null,
  ].filter(Boolean) as string[];
  const ink = open ? v2.color.onAccent : v2.color.subtle;
  return (
    <View style={{ backgroundColor: v2.color.card, borderRadius: 16, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10, gap: 6 }}>
        <Line gap={8}>
          <Txt v="title" weight={600} ltr numberOfLines={1} style={{ flex: 1, fontSize: 17, lineHeight: 24, color: open ? v2.color.ink : v2.color.subtle }}>{`${post.brand} ${post.model}`}</Txt>
          {open && post.type === "sale" && post.quantity > 1 ? (
            <View style={{ backgroundColor: v2.color.accentSoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Txt v="caption" weight={600} style={{ color: v2.color.accent, fontSize: 12.5, lineHeight: 17 }}>{t("market.pcs", { n: post.quantity })}</Txt>
            </View>
          ) : null}
        </Line>
        {facts.length ? (
          <Line gap={6} style={{ flexWrap: "wrap" }}>
            {facts.map((f) => (
              <View key={f} style={{ backgroundColor: v2.color.sunken, borderRadius: 6, paddingHorizontal: 8, height: 22, justifyContent: "center" }}>
                <Txt v="caption" weight={500} style={{ fontSize: 12.5, lineHeight: 17 }}>{f}</Txt>
              </View>
            ))}
          </Line>
        ) : null}
        <Line gap={14}>
          <Line gap={4}><Icon name="eye" size={15} tint={v2.color.muted} /><Txt v="caption" style={{ color: v2.color.muted }}>{t("myOffers.views", { n: post.views })}</Txt></Line>
          <Line gap={4}><Icon name="chat" size={15} tint={v2.color.muted} /><Txt v="caption" style={{ color: v2.color.muted }}>{post.type === "sale" ? t("myOffers.chats", { n: post.chatCount }) : t("myOffers.replies", { n: post.chatCount })}</Txt></Line>
          <Txt v="caption" style={{ color: v2.color.subtle }}>{ago(post.createdAt, lang)}</Txt>
        </Line>
      </View>
      <Line gap={8} style={{ backgroundColor: open ? v2.color.accent : v2.color.sunken, borderTopWidth: 2, borderStyle: "dashed", borderTopColor: open ? "#a96f03" : "rgba(168,156,132,0.5)", paddingVertical: 8, paddingStart: 14, paddingEnd: 8 }}>
        <View style={{ flex: 1, flexDirection: "row", direction: "ltr", alignItems: "baseline", gap: 4, justifyContent: rtl ? "flex-end" : "flex-start" }}>
          {rtl && post.price ? <Txt v="caption" weight={600} style={{ color: ink }}>{t("common.currency")}</Txt> : null}
          <Txt v="price" ltr={!!post.price} style={{ color: ink, fontSize: post.price ? 20 : 16, lineHeight: 26 }}>{post.price ? money(post.price) : t("market.noPrice")}</Txt>
          {rtl || !post.price ? null : <Txt v="caption" weight={600} style={{ color: ink }}>{t("common.currency")}</Txt>}
        </View>
        {open ? (
          <Line gap={6}>
            <Pressable onPress={() => push({ pathname: "/post/new", params: { edit: post.id } })} accessibilityRole="button" style={{ height: 40, paddingHorizontal: 14, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.65)", justifyContent: "center" }}>
              <Txt v="label" weight={600} style={{ color: v2.color.onAccent }}>{t("myOffers.edit")}</Txt>
            </Pressable>
            <Pressable onPress={() => push({ pathname: "/close/[id]", params: { id: post.id } })} accessibilityRole="button" style={{ height: 40, paddingHorizontal: 14, borderRadius: 10, backgroundColor: v2.color.onAccent, justifyContent: "center" }}>
              <Txt v="label" weight={600} style={{ color: "#fadba4" }}>{t("myOffers.close")}</Txt>
            </Pressable>
          </Line>
        ) : (
          <Txt v="caption" weight={600} style={{ color: v2.color.subtle, paddingEnd: 6 }}>{post.outcome === "sold" ? t("myOffers.soldUnits", { n: post.outcomeUnits ?? post.quantity }) : t("myOffers.notSold")}</Txt>
        )}
      </Line>
    </View>
  );
}
