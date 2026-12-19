import { useQuery } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useTranslation } from "react-i18next";

import { chats } from "../../api/endpoints";
import type { Chat } from "../../api/types";
import { senderColour } from "../../features/chat/ui";
import { ComingSoon } from "../../features/ComingSoon";
import { ago, clock, isToday } from "../../lib/format";
import { useAuth } from "../../state/auth";
import { useLang } from "../../state/settings";
import { colors } from "../../theme";
import { AppBar, Chip, Screen, StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

/** Screen 06 · Private chats only (the market room is its own tab). */
export default function MessagesTab() {
  const { t } = useTranslation();
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  if (!approved) return <ComingSoon title={t("tabs.messages")} icon="chat" needsApproval />;
  return <ChatList />;
}

function ChatList() {
  const { t } = useTranslation();
  const lang = useLang();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const q = useQuery({ queryKey: ["chats"], queryFn: chats.list, refetchInterval: 15_000 });
  // `q` is a new object every render; keying the callback on `refetch` keeps the
  // effect from re-running itself into a refetch loop.
  const { refetch: refetchChats } = q;
  useFocusEffect(useCallback(() => { refetchChats(); }, [refetchChats]));
  const list = (q.data?.chats ?? []).filter((c) => !unreadOnly || c.unreadCount > 0);

  return (
    <Screen bg="surface">
      <AppBar title={t("chats.title")} onBack={false} />
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        <Chip label={t("chats.all")} on={!unreadOnly} onPress={() => setUnreadOnly(false)} />
        <Chip label={t("chats.unread")} on={unreadOnly} count={q.data?.unreadTotal || undefined} onPress={() => setUnreadOnly(true)} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : <StateView kind="empty" body={t("chats.none")} />}
        renderItem={({ item }) => <Row chat={item} lang={lang} />}
      />
    </Screen>
  );
}

function Row({ chat, lang }: { chat: Chat; lang: "ar" | "en" }) {
  const { t } = useTranslation();
  const name = chat.counterpart?.name ?? t("market.merchant");
  const post = typeof chat.post === "object" && chat.post ? chat.post : null;
  const at = chat.lastMessage?.at;
  const unread = chat.unreadCount > 0;
  const rtl = lang === "ar";
  return (
    <Pressable onPress={() => router.push({ pathname: "/chat/[id]", params: { id: chat.id } })} style={({ pressed }) => ({ backgroundColor: pressed ? colors["surface-sunken"] : colors.surface })}>
      {/* Geometry on a plain View, every block sized: the avatar cannot shrink, the text column
          takes the rest and clips, so a long preview line ends inside the row instead of running
          off the edge of the screen. */}
      <View
        style={{
          direction: rtl ? "rtl" : "ltr",
          flexDirection: "row",
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
          width: "100%",
          alignItems: "flex-start",
        }}
      >
        <View style={{ width: 48, height: 48, flexShrink: 0, borderRadius: 24, backgroundColor: colors["surface-sunken"], alignItems: "center", justifyContent: "center" }}>
          <Txt v="title" color={senderColour(chat.counterpart?.id)}>{name.slice(0, 1)}</Txt>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
            <Txt v="label" weight={600} style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{name}</Txt>
            {at ? <Txt v="caption" color={unread ? "primary" : "ink-muted"} weight={unread ? 600 : 400} ltr>{isToday(at) ? clock(at) : ago(at, lang)}</Txt> : null}
          </View>
          {post ? <Txt v="caption" color="primary" numberOfLines={1}>{t("chat.about")} {post.brand} {post.model}</Txt> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
            <Txt v="body-sm" color="ink-muted" style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{chat.lastMessage?.preview || (chat.lastMessage ? t("chats.photo") : "")}</Txt>
            {unread ? (
              <View style={{ minWidth: 22, height: 22, flexShrink: 0, borderRadius: 11, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
                <Txt v="caption" weight={700} color="on-accent" ltr style={{ fontSize: 12, lineHeight: 16 }}>{String(chat.unreadCount)}</Txt>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}
