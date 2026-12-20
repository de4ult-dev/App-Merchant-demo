import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { push } from "../lib/nav";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useTranslation } from "react-i18next";

import { saved } from "../api/endpoints";
import type { SavedItem } from "../api/types";
import { ago, ltr, money } from "../lib/format";
import { useLang } from "../state/settings";
import { colors, radius, shadow } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Button, Screen, Segmented, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

type Tab = "offer" | "announcement";

/**
 * Screen 26 · Saved. Two kinds, as the backend keeps them: stories from the news (09)
 * and offers. A saved "offer" in the backend is an offer on a buyer request, not a market post.
 */
export default function Saved() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("announcement");
  const q = useQuery({ queryKey: ["saved", "list", tab], queryFn: () => saved.list({ kind: tab, limit: 50 }) });
  useFocusEffect(
    useCallback(() => {
      q.refetch();
    }, [q.refetch]), // eslint-disable-line react-hooks/exhaustive-deps
  );
  const remove = useMutation({
    mutationFn: ({ kind, id }: { kind: Tab; id: string }) => saved.unsave(kind, id),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["saved"] });
      qc.invalidateQueries({ queryKey: ["merchant", "counters"] });
    },
  });
  const counts = q.data?.counts;

  return (
    <Screen>
      <AppBar title={t("saved.title")} />
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16, paddingBottom: 12 }}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "announcement", label: t("saved.news"), count: counts?.announcement },
            { value: "offer", label: t("saved.offers"), count: counts?.offer },
          ]}
        />
      </View>
      <FlatList
        data={q.data?.items ?? []}
        keyExtractor={(it, i) => `${it.kind}-${it.kind === "offer" ? it.offer?.id : it.announcement?.id}-${i}`}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        ListEmptyComponent={
          q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : (
            <StateView kind="empty" title={tab === "offer" ? t("saved.noneOffers") : t("saved.noneNews")} body={tab === "announcement" ? t("saved.noneNewsSub") : undefined} />
          )
        }
        renderItem={({ item }) => <SavedCard item={item} onRemove={(kind, id) => remove.mutate({ kind, id })} />}
      />
    </Screen>
  );
}

function SavedCard({ item, onRemove }: { item: SavedItem; onRemove: (kind: Tab, id: string) => void }) {
  const { t } = useTranslation();
  const lang = useLang();

  if (item.kind === "announcement") {
    const a = item.announcement;
    if (!a) {
      return <Gone text={t("saved.unpublished")} />;
    }
    return (
      <Pressable
        disabled={!item.available}
        onPress={() => push({ pathname: "/news/[id]", params: { id: a.id } })}
        style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, gap: 6, ...shadow.card, opacity: item.available ? 1 : 0.7 }}
      >
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
          <Txt v="label" weight={700} style={{ flex: 1 }} numberOfLines={2}>{a.title}</Txt>
          <Pressable onPress={() => onRemove("announcement", a.id)} hitSlop={10} accessibilityLabel={t("article.unsave")}>
            <Icon name="bookmark" size={22} color="primary" filled />
          </Pressable>
        </View>
        <Txt v="body-sm" color="ink-muted" numberOfLines={2}>{a.body}</Txt>
        <Txt v="caption" color="ink-subtle">{item.available ? ago(a.publishedAt ?? a.createdAt, lang) : t("saved.unpublished")}</Txt>
      </Pressable>
    );
  }

  const o = item.offer;
  const r = item.request;
  if (!o) return <Gone text={t("saved.removed")} />;
  const title = [r?.brand, r?.model, r?.storage ? ltr(r.storage) : null].filter(Boolean).join(" ");
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, gap: 8, ...shadow.card, opacity: item.available ? 1 : 0.8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ backgroundColor: item.available ? colors["primary-soft"] : colors["surface-sunken"], borderRadius: radius.sm, paddingHorizontal: 8, height: 24, justifyContent: "center" }}>
          <Txt v="caption" weight={700} color={item.available ? "primary" : "ink-muted"}>{t("saved.request")}</Txt>
        </View>
        <Txt v="title" style={{ flex: 1, fontSize: 17, lineHeight: 24 }} numberOfLines={1}>{title || "—"}</Txt>
        <Icon name="bookmark" size={22} color="primary" filled />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Txt v="caption" color="ink-muted">{[o.condition ? t(`condition.${o.condition}`) : null, r ? t("market.pcs", { n: r.quantity }) : null].filter(Boolean).join(" · ")}</Txt>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
          <Txt v="caption" color="ink-muted">{t("saved.offerPrice")}</Txt>
          <Txt v="price-row" ltr>{money(o.price)}</Txt>
          <Txt v="caption" color="ink-muted">{t("common.currency")}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
        <Txt v="caption" color="ink-muted" style={{ flex: 1 }}>{item.available ? "" : t("saved.closed")}</Txt>
        <Button kind="secondary" size="sm" label={t("saved.remove")} onPress={() => onRemove("offer", o.id)} />
      </View>
    </View>
  );
}

function Gone({ text }: { text: string }) {
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, ...shadow.card, opacity: 0.7 }}>
      <Txt v="body-sm" color="ink-muted">{text}</Txt>
    </View>
  );
}
