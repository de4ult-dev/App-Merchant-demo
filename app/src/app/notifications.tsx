import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { notifications } from "../api/endpoints";
import type { AppNotification } from "../api/types";
import { clock, isToday, isYesterday } from "../lib/format";
import { useLang } from "../state/settings";
import { colors } from "../theme";
import { Icon, IconName } from "../ui/Icon";
import { AppBar, Card, Chip, Screen, SectionHeader, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

type Cat = "all" | "prices" | "messages" | "offers" | "news";

/** Screen 19 · Notifications, grouped by day, each kind with its own colour and icon. */
export default function Notifications() {
  const { t } = useTranslation();
  const lang = useLang();
  const qc = useQueryClient();
  const [cat, setCat] = useState<Cat>("all");
  const q = useQuery({ queryKey: ["notifications", cat], queryFn: () => notifications.list({ category: cat, limit: 50 }) });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const readAll = useMutation({ mutationFn: notifications.readAll, onSuccess: invalidate });

  async function open(n: AppNotification) {
    if (!n.read) notifications.read(n.id).then(invalidate).catch(() => undefined);
    const to = target(n);
    if (to) router.push(to as never);
  }

  const items = q.data?.items ?? [];
  const groups: [string, AppNotification[]][] = [
    [t("common.today"), items.filter((n) => isToday(n.createdAt))],
    [t("common.yesterday"), items.filter((n) => isYesterday(n.createdAt))],
    [lang === "ar" ? "قبل كده" : "Earlier", items.filter((n) => !isToday(n.createdAt) && !isYesterday(n.createdAt))],
  ];
  const unread = q.data?.unread;

  return (
    <Screen>
      <AppBar title={t("notifications.title")} />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }} style={{ backgroundColor: colors.surface, flexGrow: 0 }}>
          {(["all", "prices", "messages", "offers", "news"] as Cat[]).map((c) => (
            <Chip key={c} label={t(`notifications.${c}`)} on={cat === c} count={unread?.[c] || undefined} onPress={() => setCat(c)} />
          ))}
        </ScrollView>
      </View>
      <ScrollView refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />} contentContainerStyle={{ paddingBottom: 24 }}>
        {q.isLoading ? <StateView kind="loading" /> : null}
        {q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : null}
        {q.data && !items.length ? <StateView kind="empty" title={t("notifications.none")} /> : null}
        {groups.map(([title, list], gi) =>
          list.length ? (
            <View key={title}>
              <SectionHeader
                title={title}
                end={gi === 0 && (unread?.all ?? 0) > 0 ? <Pressable onPress={() => readAll.mutate()}><Txt v="caption" weight={600} color="primary">{t("notifications.markAll")}</Txt></Pressable> : undefined}
              />
              <Card style={{ marginHorizontal: 16 }}>
                {list.map((n, i) => {
                  const k = KIND[n.type] ?? KIND.news;
                  return (
                    <Pressable key={n.id} onPress={() => open(n)} style={{ flexDirection: "row", gap: 12, padding: 12, alignItems: "flex-start", backgroundColor: n.read ? colors.surface : colors["primary-soft"], borderBottomWidth: i < list.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
                      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors[k.bg], alignItems: "center", justifyContent: "center" }}>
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
  news: { bg: "surface-sunken", fg: "ink-muted" },
  account_status: { bg: "success-soft", fg: "success" },
};

function iconFor(n: AppNotification): IconName {
  switch (n.type) {
    case "price_change": return "tag";
    case "daily_digest": return "clock";
    case "chat_reply": case "support_reply": return "chat";
    case "mention": case "offer_on_request": return "bag";
    case "account_status": return "check";
    default: return "news";
  }
}

/** Where a notification leads. News and account targets open their tab until phase 3. */
function target(n: AppNotification): string | object | null {
  switch (n.type) {
    case "price_change":
      return n.data.phoneModelId ? { pathname: "/phone/[id]", params: { id: n.data.phoneModelId } } : "/changes";
    case "daily_digest": return "/changes";
    case "chat_reply": return n.data.chatId ? { pathname: "/chat/[id]", params: { id: n.data.chatId } } : "/messages";
    case "support_reply": return "/messages";
    case "mention": case "offer_on_request": return "/market";
    case "news": return "/news";
    case "account_status": return "/";
    default: return null;
  }
}
