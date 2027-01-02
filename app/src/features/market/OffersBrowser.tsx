import { useInfiniteQuery } from "@tanstack/react-query";
import { push } from "../../lib/nav";
import { useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { market } from "../../api/endpoints";
import { useBrands } from "../../api/hooks";
import { openPostChat } from "./actions";
import { RoomOfferCard } from "./PostCard";
import { Chip, ChipRow } from "../../ui/layout";
import { SearchField } from "../../ui/SearchField";
import { Button, StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

type Kind = "all" | "sale" | "wanted";

/**
 * The market's open offers: the search box, the type switch, the brand chips and the list.
 * Used by the offers screen and the market tab, so it takes its query from props and leaves the
 * header to the screen.
 */
export function OffersBrowser({ initialQuery, label, focus }: { initialQuery?: string; label?: string; focus?: boolean }) {
  const { t } = useTranslation();
  // The search box is the screen's own: it starts from whatever the phone's page sent, and it
  // waits for the typing to stop before it asks the server, so a word is one request.
  const [text, setText] = useState(initialQuery ?? "");
  const [modelQ, setModelQ] = useState(initialQuery);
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
    <>
      <View style={{ paddingBottom: 12, gap: 12 }}>
        <SearchField value={text} onChange={setText} placeholder={t("offers.searchPh")} autoFocus={focus} />
        {/* One chip row: sell / buy first, then the brands (or "all offers" when a model is picked). */}
        <ChipRow>
          <Chip label={t("offers.all")} on={kind === "all"} onPress={() => setKind("all")} />
          <Chip label={t("postType.sale")} on={kind === "sale"} onPress={() => setKind("sale")} />
          <Chip label={t("postType.wanted")} on={kind === "wanted"} onPress={() => setKind("wanted")} />
          {modelQ ? (
            <Chip label={t("offers.seeAll")} onPress={() => { setText(""); setModelQ(undefined); }} />
          ) : (
            (brands.data ?? []).map((b) => <Chip key={b} ltr label={b} on={brand === b} onPress={() => setBrand(brand === b ? undefined : b)} />)
          )}
        </ChipRow>
      </View>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={total ? <Txt v="caption" color="ink-muted">{t("offers.sub", { n: total })}</Txt> : undefined}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        onEndReached={() => q.hasNextPage && q.fetchNextPage()}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : modelQ ? (
          <View style={{ alignItems: "center", gap: 12 }}>
            <StateView kind="empty" title={t("offers.noneModel")} />
            <Button kind="secondary" label={t("offers.askModel")} onPress={() => push({ pathname: "/post/new", params: { type: "wanted", q: label ?? modelQ } })} />
          </View>
        ) : <StateView kind="empty" title={t("offers.none")} />}
        renderItem={({ item }) => (
          <RoomOfferCard
            post={item}
            onPrivate={item.isMine ? undefined : () => openPostChat(item.id)}
            onClose={item.isMine ? () => push({ pathname: "/close/[id]", params: { id: item.id } }) : undefined}
          />
        )}
      />
    </>
  );
}
