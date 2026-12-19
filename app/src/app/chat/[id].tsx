import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { chats, market, PickedImage, uploads } from "../../api/endpoints";
import type { ChatMessage } from "../../api/types";
import { Bubble, Composer, DayDivider, senderColour } from "../../features/chat/ui";
import { isToday, isYesterday, money } from "../../lib/format";
import { emitAck, newClientId, useRoom, useSocketEvent } from "../../realtime/socket";
import { useAuth } from "../../state/auth";
import { colors, radius } from "../../theme";
import { Icon } from "../../ui/Icon";
import { StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

type Row = { kind: "msg"; key: string; msg: ChatMessage } | { kind: "day"; key: string; label: string };

/** Screen 07 · Private chat between two merchants, usually about one market post. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const myName = useAuth((s) => s.merchant?.merchant.displayName) ?? "";

  const chat = useQuery({ queryKey: ["chats", id], queryFn: () => chats.get(id) });
  const c = chat.data?.chat;
  const post = c && typeof c.post === "object" && c.post ? c.post : null;
  // The chat says which post it is about, not whose it is: ask the post.
  const postFull = useQuery({ queryKey: ["market", "post", post?.id], queryFn: () => market.get(post!.id), enabled: !!post?.id });
  const mine = postFull.data?.post.isMine;
  const open = (postFull.data?.post.status ?? post?.status) === "open";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [typing, setTyping] = useState(false);

  const markRead = useCallback(() => {
    chats.read(id).then(() => qc.invalidateQueries({ queryKey: ["chats"] })).catch(() => undefined);
  }, [id, qc]);

  const load = useCallback(async (before?: string) => {
    const h = await chats.history(id, before).catch(() => null);
    if (h) {
      setMessages((cur) => (before ? [...h.messages, ...cur] : h.messages));
      setHasMore(h.hasMore);
    }
    setLoading(false);
  }, [id]);
  useEffect(() => {
    let alive = true;
    chats.history(id).then(
      (h) => {
        if (!alive) return;
        setMessages(h.messages);
        setHasMore(h.hasMore);
        setLoading(false);
      },
      () => alive && setLoading(false),
    );
    markRead();
    return () => {
      alive = false;
    };
  }, [id, markRead]);

  useRoom("chat:join", "chat:leave", { chatId: id });
  useSocketEvent<{ message: ChatMessage }>("chat:message", ({ message }) => {
    if (message.chat !== id) return;
    setMessages((cur) => {
      if (cur.some((m) => m.id === message.id)) return cur;
      const fromMe = message.sender?.id === me?.id;
      const rest = fromMe ? cur.filter((m) => !(m.pending && m.body === message.body)) : cur;
      return [...rest, message];
    });
    if (message.sender?.id !== me?.id) markRead();
  });
  useSocketEvent<{ chatId: string }>("chat:typing", ({ chatId }) => {
    if (chatId !== id) return;
    setTyping(true);
    setTimeout(() => setTyping(false), 3500);
  });

  async function send(body: string, attachments?: string[]) {
    const clientId = newClientId();
    const pending: ChatMessage = { id: clientId, clientId, chat: id, sender: { id: me?.id ?? null, name: myName, role: "merchant" }, body, attachments: [], createdAt: new Date().toISOString(), pending: true };
    setMessages((cur) => [...cur, pending]);
    const ack = await emitAck<ChatMessage>("chat:message", { chatId: id, body, attachments, clientId });
    setMessages((cur) => {
      if (!ack.ok) return cur;
      const rest = cur.filter((m) => m.clientId !== clientId);
      return ack.message && !rest.some((m) => m.id === ack.message!.id) ? [...rest, ack.message] : rest;
    });
  }

  async function sendImage() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const img: PickedImage = { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg" };
    const up = await uploads.image(img).catch(() => null);
    if (up) await emitAck("chat:message", { chatId: id, body: "", attachments: [up.attachment.key], clientId: newClientId() });
  }

  const rows = useMemo(() => {
    const out: Row[] = [];
    let last = "";
    for (const m of messages) {
      const day = new Date(m.createdAt).toDateString();
      if (day !== last) {
        last = day;
        out.push({ kind: "day", key: `d-${day}`, label: isToday(m.createdAt) ? t("common.today") : isYesterday(m.createdAt) ? t("common.yesterday") : new Date(m.createdAt).toLocaleDateString() });
      }
      out.push({ kind: "msg", key: m.id, msg: m });
    }
    return out.reverse();
  }, [messages, t]);

  const name = c?.counterpart?.name ?? t("market.merchant");

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors["surface-chat"] }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ backgroundColor: colors.surface, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, height: 56 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/messages"))} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="back" />
          </Pressable>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors["surface-sunken"], alignItems: "center", justifyContent: "center" }}>
            <Txt v="label" weight={700} color={senderColour(c?.counterpart?.id)}>{name.slice(0, 1)}</Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="label" weight={600} numberOfLines={1}>{name}</Txt>
            <Txt v="caption" color={typing ? "success" : "ink-muted"}>{typing ? t("chat.typing") : " "}</Txt>
          </View>
        </View>
        {post ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors["primary-soft"] }}>
            <Icon name="tag" size={16} color="primary" />
            <Txt v="caption" color="primary" style={{ flex: 1 }} numberOfLines={1}>
              {mine ? t("chat.yourOffer") : t("chat.about")}: {post.brand} {post.model}{post.price ? ` · ${money(post.price)} ${t("common.currency")}` : ""}
            </Txt>
            {mine && open ? (
              <Pressable onPress={() => router.push({ pathname: "/close/[id]", params: { id: post.id, chatWith: c?.counterpart?.id ?? "", name } })} style={{ paddingHorizontal: 12, height: 30, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: "center" }}>
                <Txt v="caption" weight={600} color="primary">{t("chat.closeOffer")}</Txt>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {chat.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => chat.refetch()} /> : null}
      <FlatList
        inverted
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{ paddingVertical: 8 }}
        onEndReached={() => hasMore && messages[0] && load(messages[0].id)}
        ListFooterComponent={
          !hasMore && !loading ? (
            <View style={{ alignSelf: "center", flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: colors["accent-soft"], borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 6, margin: 12 }}>
              <Icon name="lock" size={14} color="on-accent" />
              <Txt v="caption" color="on-accent">{t("chat.hidden")}</Txt>
            </View>
          ) : undefined
        }
        renderItem={({ item }) =>
          item.kind === "day" ? (
            <DayDivider label={item.label} />
          ) : (
            <Bubble mine={item.msg.sender?.id === me?.id} body={item.msg.body} attachments={item.msg.attachments} at={item.msg.createdAt} pending={item.msg.pending} />
          )
        }
      />
      <Composer
        placeholder={t("chat.ph")}
        onSend={(text) => send(text)}
        onAttach={sendImage}
        onTyping={() => emitAck("chat:typing", { chatId: id }, 1000)}
      />
    </KeyboardAvoidingView>
  );
}
