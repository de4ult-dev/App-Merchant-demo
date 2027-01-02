import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { push } from "../lib/nav";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { notifications } from "../api/endpoints";
import type { AppNotification } from "../api/types";
import { clock, isToday, isYesterday } from "../lib/format";
import { useLang } from "../state/settings";
import { colors } from "../theme";
import { Icon, IconName } from "../ui/Icon";
import { Card, Screen, SectionHeader, StateView } from "../ui/kit";
import { Chip, ScreenHeader, useBottomSpace } from "../ui/layout";
import { Txt } from "../ui/Txt";
import { target } from "../features/notifications/target";
import { usePull } from "../lib/usePull";

type Cat = "all" | "prices" | "messages" | "offers" | "news";

/** Notifications: the header with the kinds as chips, grouped by day. */
export default function Notifications() {
  const bottom = useBottomSpace();
  const { t } = useTranslation();
  const lang = useLang();
  const qc = useQueryClient();
  const [cat, setCat] = useState<Cat>("all");
  const q = useQuery({ queryKey: ["notifications", cat], queryFn: () => notifications.list({ category: cat, limit: 50 }) });
  const pull = usePull(q.refetch);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const readAll = useMutation({ mutationFn: notifications.readAll, onSuccess: invalidate });

  async function open(n: AppNotification) {
    if (!n.read) notifications.read(n.id).then(invalidate).catch(() => undefined);
    const to = target(n);
    if (to) push(to as never);
  }

  const items = q.data?.items ?? [];
  const groups: [string, AppNotification[]][] = [
    [t("common.today"), items.filter((n) => isToday(n.createdAt))],
    [t("common.yesterday"), items.filter((n) => isYesterday(n.createdAt))],
    [lang === "ar" ? "قبل كده" : "Earlier", items.filter((n) => !isToday(n.createdAt) && !isYesterday(n.createdAt))],
  ];
  const unread = q.data?.unread;

  return (
    <Screen bg="surface-page" top={false}>
      <ScreenHeader
        back
        title={t("notifications.title")}
        end={(unread?.all ?? 0) > 0 ? (
          <Pressable onPress={() => readAll.mutate()} accessibilityRole="button" style={{ height: 44, justifyContent: "center", paddingHorizontal: 10 }}>
            <Txt v="label" weight={600} color="primary">{t("notifications.markAll")}</Txt>
          </Pressable>
        ) : undefined}
      >
        {(["all", "prices", "messages", "offers", "news"] as Cat[]).map((c) => (
          <Chip key={c} label={t(`notifications.${c}`)} on={cat === c} count={unread?.[c] || undefined} onPress={() => setCat(c)} />
        ))}
      </ScreenHeader>
      <ScrollView refreshControl={<RefreshControl {...pull} />} contentContainerStyle={{ paddingBottom: bottom }}>
        {q.isLoading ? <StateView kind="loading" /> : null}
        {q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : null}
        {q.data && !items.length ? <StateView kind="empty" title={t("notifications.none")} /> : null}
        {groups.map(([title, list]) =>
          list.length ? (
            <View key={title}>
              <SectionHeader title={title} />
              <Card style={{ marginHorizontal: 16 }}>
                {list.map((n, i) => {
                  const k = KIND[n.type] ?? KIND.news;
                  return (
                    <Pressable key={n.id} onPress={() => open(n)} style={{ flexDirection: "row", direction: lang === "ar" ? "rtl" : "ltr", gap: 12, padding: 12, alignItems: "flex-start", backgroundColor: n.read ? colors.surface : colors["surface-sunken"], borderBottomWidth: i < list.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
                      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors[k.bg], alignItems: "center", justifyContent: "center" }}>
                        <Icon name={iconFor(n)} size={20} color={k.fg} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Txt v="label" weight={n.read ? 500 : 700}>{n.title}</Txt>
                        {n.body ? <Txt v="caption" color="ink-muted">{n.body}</Txt> : null}
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 8 }}>
                        <Txt v="caption" color="ink-muted" ltr>{clock(n.createdAt)}</Txt>
                        {!n.read ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </Card>
            </View>
          ) : null,
        )}
      </ScrollView>
    </Screen>
  );
}

const KIND: Record<string, { bg: keyof typeof colors; fg: keyof typeof colors }> = {
  price_up: { bg: "price-up-soft", fg: "price-up" },
  price_change: { bg: "price-down-soft", fg: "price-down" },
  daily_digest: { bg: "primary-soft", fg: "primary" },
  chat_reply: { bg: "primary-soft", fg: "primary" },
  support_reply: { bg: "primary-soft", fg: "primary" },
  mention: { bg: "accent-soft", fg: "on-accent" },
  offer_on_request: { bg: "accent-soft", fg: "on-accent" },
  market_post: { bg: "accent-soft", fg: "on-accent" },
  news: { bg: "surface-sunken", fg: "ink-muted" },
  account_status: { bg: "success-soft", fg: "success" },
};

function iconFor(n: AppNotification): IconName {
  switch (n.type) {
    case "price_change": return "tag";
    case "daily_digest": return "clock";
    case "chat_reply": case "support_reply": return "chat";
    case "market_post": case "mention": case "offer_on_request": return "bag";
    case "account_status": return "check";
    default: return "news";
  }
}
