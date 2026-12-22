import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { push } from "../../lib/nav";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, View } from "react-native";
import { useTranslation } from "react-i18next";

import { chats, group, market } from "../../api/endpoints";
import type { Chat } from "../../api/types";
import { senderColour } from "../../features/chat/ui";
import { contactNameFor, loadContactMap } from "../../features/contacts/store";
import { ComingSoon } from "../../features/ComingSoon";
import { ago, clock, isToday } from "../../lib/format";
import { useAuth } from "../../state/auth";
import { useLang } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { AppBar, Button, Chip, Screen, StateView } from "../../ui/kit";
import { ChevronForward, Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/** Screen 06 · The market room pinned on top, then the private chats with merchants. */
export default function MessagesTab() {
  const { t } = useTranslation();
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  if (!approved) return <ComingSoon title={t("tabs.messages")} icon="chat" needsApproval />;
  return <ChatList />;
}

function ChatList() {
  const { t } = useTranslation();
  const lang = useLang();
  useEffect(() => { void loadContactMap(); }, []);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const q = useQuery({ queryKey: ["chats"], queryFn: chats.list, refetchInterval: 15_000 });
  // What the pinned marketplace row says about itself: how many merchants are in the room and how
  // many offers are open right now.
  const room = useQuery({ queryKey: ["group", "info"], queryFn: group.info, refetchInterval: 60_000 });
  const openOffers = useQuery({ queryKey: ["market", "open-count"], queryFn: () => market.list({ type: "all", limit: 1 }), refetchInterval: 60_000 });
  // `q` is a new object every render; keying the callback on `refetch` keeps the
  // effect from re-running itself into a refetch loop.
  const { refetch: refetchChats } = q;
  useFocusEffect(useCallback(() => { refetchChats(); }, [refetchChats]));
  // A chat exists only once it has something in it: an empty thread (a create that never got
  // its first message) is not a conversation and has no place in this list.
  /** Deleting a chat is his side only; the other person keeps theirs. */
  function confirmHide(chat: Chat) {
    const name = contactNameFor(chat.counterpart?.id) ?? chat.counterpart?.name ?? t("market.merchant");
    Alert.alert(t("chats.deleteTitle"), t("chats.deleteBody", { name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("chats.delete"),
        style: "destructive",
        onPress: () => {
          void chats.hide(chat.id).then(() => q.refetch());
        },
      },
    ]);
  }

  const list = (q.data?.chats ?? [])
    .filter((c) => Boolean(c.lastMessage))
    .filter((c) => !unreadOnly || c.unreadCount > 0);

  return (
    <Screen bg="surface">
      <AppBar title={t("chats.title")} onBack={false} />
      {/* The marketplace thread, pinned above the private chats and drawn as what it is: the
          room every merchant is in, not a conversation with one person. */}
      <MarketplaceRow members={room.data?.group.memberCount} offers={openOffers.data?.total} />
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        <Chip label={t("chats.all")} on={!unreadOnly} onPress={() => setUnreadOnly(false)} />
        <Chip label={t("chats.unread")} on={unreadOnly} count={q.data?.unreadTotal || undefined} onPress={() => setUnreadOnly(true)} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : <NoChats />}
        renderItem={({ item }) => <Row chat={item} lang={lang} onDelete={() => confirmHide(item)} />}
      />
      {/* The way into the address book: one floating button, icon only, bottom-left. */}
      <Pressable
        onPress={() => push("/contacts")}
        accessibilityRole="button"
        accessibilityLabel={t("contacts.title")}
        style={{ position: "absolute", left: 16, bottom: 16, width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, ...shadow.pop }}
      >
        <Icon name="user" size={24} color="on-primary" />
      </Pressable>
    </Screen>
  );
}

/**
 * The market room as the first conversation in the list: a filled card in the app's own colour
 * with the marketplace mark, so it cannot be mistaken for a thread with one merchant.
 */
function MarketplaceRow({ members, offers }: { members?: number; offers?: number }) {
  const { t } = useTranslation();
  return (
    <Pressable onPress={() => push("/room")} accessibilityRole="button" accessibilityLabel={t("chats.marketRow")} style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 14,
          borderRadius: radius.lg,
          backgroundColor: colors.primary,
          ...shadow.card,
        }}
      >
        <View style={{ width: 48, height: 48, flexShrink: 0, borderRadius: 24, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
          <Icon name="bag" size={22} color="on-accent" />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="label" weight={700} color="on-primary" numberOfLines={1}>{t("chats.marketRow")}</Txt>
          <Txt v="caption" color="on-primary-muted" numberOfLines={1}>
            {members !== undefined && offers !== undefined ? t("chats.marketSub", { n: members.toLocaleString("en-US"), o: offers.toLocaleString("en-US") }) : t("chats.marketHint")}
          </Txt>
        </View>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" }}>
          <ChevronForward size={14} color="on-primary" />
        </View>
      </View>
    </Pressable>
  );
}

/** Nothing to show yet: say what this screen is for, and open the door to the market. */
function NoChats() {
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: "center", paddingHorizontal: 32, paddingTop: 48, gap: 10 }}>
      <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors["primary-soft"], alignItems: "center", justifyContent: "center" }}>
        <Icon name="chat" size={36} color="primary" />
      </View>
      <Txt v="title" align="center" style={{ marginTop: 4 }}>{t("chats.emptyTitle")}</Txt>
      <Txt v="body-sm" color="ink-muted" align="center">{t("chats.emptyBody")}</Txt>
      <View style={{ marginTop: 10, minWidth: 220 }}>
        <Button kind="primary" icon="bag" label={t("chats.emptyCta")} onPress={() => push("/market")} full />
      </View>
    </View>
  );
}

/** One or two chats leave most of the screen white: fill it with the way to get another one. */

/** The backend stores [image] / [voice] markers, so the line can be said in the reader's language. */
function previewText(preview: string | null | undefined, t: (key: string) => string) {
  if (!preview) return "";
  if (preview === "[image]") return `📷 ${t("chats.photo")}`;
  if (preview === "[voice]") return `🎤 ${t("chats.voice")}`;
  if (preview === "[file]") return t("chats.file");
  return preview;
}

function Row({ chat, lang, onDelete }: { chat: Chat; lang: "ar" | "en"; onDelete?: () => void }) {
  const { t } = useTranslation();
  const name = contactNameFor(chat.counterpart?.id) ?? chat.counterpart?.name ?? t("market.merchant");
  const post = typeof chat.post === "object" && chat.post ? chat.post : null;
  const at = chat.lastMessage?.at;
  const unread = chat.unreadCount > 0;
  const rtl = lang === "ar";
  return (
    <Pressable
      onPress={() => push({ pathname: "/chat/[id]", params: { id: chat.id } })}
      onLongPress={onDelete}
      accessibilityLabel={name}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors["surface-sunken"] : colors.surface })}
    >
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
            <Txt v="body-sm" color="ink-muted" style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{previewText(chat.lastMessage?.preview, t)}</Txt>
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
