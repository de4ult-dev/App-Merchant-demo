import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push } from "../lib/nav";
import { useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { market } from "../api/endpoints";
import { useBrands } from "../api/hooks";
import { openPostChat } from "../features/market/actions";
import { OfferListCard } from "../features/market/PostCard";
import { colors, radius, shadow } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Button, Chip, Screen, Segmented, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { fontFamily } from "../theme/type";
import { useIsRTL } from "../state/settings";

type Kind = "all" | "sale" | "wanted";

/**
 * Screen 20 · Open offers: the market's posts without the chat, filterable by type and brand.
 * 20b: /offers?q=<model>&label=<brand model>, opened from a phone's page, shows that model only.
 * 20c: /offers?focus=1, opened from the search mark in the market header, starts in the search box.
 */
export default function Offers() {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  const params = useLocalSearchParams<{ q?: string; label?: string; focus?: string }>();
  // The search box is the screen's own: it starts from whatever the phone's page sent, and it
  // waits for the typing to stop before it asks the server, so a word is one request.
  const [text, setText] = useState(params.q ?? "");
  const [modelQ, setModelQ] = useState(params.q);
  useEffect(() => {
    const id = setTimeout(() => setModelQ(text.trim() || undefined), 300);
    return () => clearTimeout(id);
  }, [text]);
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<Kind>("all");
  const [brand, setBrand] = useState<string | undefined>();
  const brands = useBrands();
  const q = useInfiniteQuery({
    queryKey: ["market", "offers", kind, brand, modelQ],
    queryFn: ({ pageParam }) => market.list({ type: kind, brand: modelQ ? undefined : brand, q: modelQ, page: pageParam, limit: 20 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  const posts = q.data?.pages.flatMap((p) => p.posts) ?? [];
  const total = q.data?.pages[0]?.total;

  return (
    <Screen>
      <AppBar
        title={modelQ ? t("offers.forModel", { m: params.label ?? modelQ }) : t("offers.title")}
        sub={total !== undefined ? t("offers.sub", { n: total }) : undefined}
      />
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors["border-strong"], backgroundColor: colors.surface, paddingHorizontal: 10 }}>
          <Icon name="search" size={18} color="ink-muted" />
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus={params.focus === "1"}
            placeholder={t("offers.searchPh")}
            placeholderTextColor={colors["ink-subtle"]}
            returnKeyType="search"
            accessibilityLabel={t("offers.searchPh")}
            style={{ flex: 1, height: 42, fontFamily: fontFamily[400], fontSize: 15, color: colors.ink, textAlign: rtl ? "right" : "left" }}
          />
          {text ? (
            <Pressable onPress={() => setText("")} hitSlop={10} accessibilityLabel={t("offers.searchClear")}>
              <Icon name="x" size={18} color="ink-muted" />
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16 }}>
        <Segmented<Kind> value={kind} onChange={setKind} options={[{ value: "all", label: t("offers.all") }, { value: "sale", label: t("postType.sale") }, { value: "wanted", label: t("postType.wanted") }]} />
      </View>
      {modelQ ? null : <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ backgroundColor: colors.surface, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
          <Chip label={t("offers.allBrands")} on={!brand} onPress={() => setBrand(undefined)} />
          {(brands.data ?? []).map((b) => <Chip key={b} label={b} on={brand === b} onPress={() => setBrand(b)} />)}
        </ScrollView>
      </View>}
      {modelQ ? (
        <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row" }}>
          <Chip label={t("offers.seeAll")} onPress={() => setModelQ(undefined)} />
        </View>
      ) : null}
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        onEndReached={() => q.hasNextPage && q.fetchNextPage()}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : modelQ ? (
          <View style={{ alignItems: "center", gap: 12 }}>
            <StateView kind="empty" title={t("offers.noneModel")} />
            <Button kind="secondary" label={t("offers.askModel")} onPress={() => push({ pathname: "/post/new", params: { type: "wanted", q: params.label ?? modelQ } })} />
          </View>
        ) : <StateView kind="empty" title={t("offers.none")} />}
        renderItem={({ item }) => (
          <OfferListCard
            post={item}
            onContact={() => openPostChat(item.id)}
            onClose={() => push({ pathname: "/close/[id]", params: { id: item.id } })}
          />
        )}
      />
      <Pressable
        onPress={() => push({ pathname: "/post/new", params: { type: kind === "wanted" ? "wanted" : "sale" } })}
        style={{ position: "absolute", bottom: insets.bottom + 24, end: 16, height: 52, paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: colors.accent, flexDirection: "row", alignItems: "center", gap: 8, ...shadow.pop }}
      >
        <Icon name="plus" color="on-accent" />
        <Txt v="label" weight={600} color="on-accent">{t("offers.post")}</Txt>
      </Pressable>
    </Screen>
  );
}
