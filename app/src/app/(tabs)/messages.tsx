import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { push } from "../../lib/nav";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { chats, following, group, market } from "../../api/endpoints";
import type { Chat, GroupMessage, MarketPost } from "../../api/types";
import { senderColour } from "../../features/chat/ui";
import { SoldTag } from "../../features/market/PostCard";
import { contactNameFor, loadContactMap } from "../../features/contacts/store";
import { readRoomSeenAt } from "../../features/market/seen";
import { ComingSoon } from "../../features/ComingSoon";
import { ago, clock, isToday, money } from "../../lib/format";
import { useAuth } from "../../state/auth";
import { useLang } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { v2 } from "../../theme/v2";
import { AppBar, Button, Chip, Screen, StateView } from "../../ui/kit";
import { Icon } from "../../ui/Icon";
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
  const rtl = lang === "ar";
  useEffect(() => { void loadContactMap(); }, []);
  const [unreadOnly, setUnreadOnly] = useState(false);
  /** The chat whose actions are showing, and the sheet is icons only. */
  const [sheetFor, setSheetFor] = useState<Chat | null>(null);
  const q = useQuery({ queryKey: ["chats"], queryFn: chats.list, refetchInterval: 15_000 });
  // What the pinned marketplace row says about itself: how many merchants are in the room and how
  // many offers are open right now.
  // Asked with when he last had the room open, so the room row can count what is new, like a group chat.
  const [seenAt, setSeenAt] = useState(0);
  useFocusEffect(useCallback(() => { void readRoomSeenAt().then(setSeenAt); }, []));
  const room = useQuery({
    queryKey: ["group", "info", "since", seenAt],
    queryFn: () => group.info(seenAt ? new Date(seenAt).toISOString() : undefined),
    refetchInterval: 30_000,
  });
  const openOffers = useQuery({ queryKey: ["market", "open-count"], queryFn: () => market.list({ type: "all", limit: 1 }), refetchInterval: 60_000 });
  // The preview inside the room card is the room's own data: the newest offers on the board, and
  // how many of the open ones are on the models he follows.
  const board = useQuery({ queryKey: ["market", "board-open"], queryFn: () => market.list({ type: "all", status: "open", limit: 50 }), refetchInterval: 60_000 });
  const followed = useQuery({ queryKey: ["following"], queryFn: following.list, refetchInterval: 120_000 });
  const myModels = new Set((followed.data?.models ?? []).map((m) => m.phoneModel.id));
  // «New» is what he has not looked at: everything posted since he last had the room open.
  const open = board.data?.posts ?? [];
  const unseen = open.filter((post) => new Date(post.createdAt).getTime() > seenAt);
  const mine = unseen.filter((post) => post.phoneModelId && myModels.has(post.phoneModelId));
  // His models first, then the rest of what he has not seen; when there is nothing unseen at all,
  // the newest offers on the board, so the strip is never an empty band.
  const strip = mine.length ? [...mine, ...unseen.filter((post) => !mine.includes(post))] : unseen;
  const shown = (strip.length ? strip : open).slice(0, 12);
  const forMe = mine.length;
  const insets = useSafeAreaInsets();
  const myId = useAuth((st) => st.user?.id);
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
    <Screen bg="surface" top={false}>
      {/* The head runs from under the status bar down past the room card, so the room reads as
          something that lives above his conversations rather than another row in them. */}
      <View style={{ backgroundColor: v2.color.primary, paddingTop: insets.top + 8, paddingBottom: 20 }}>
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", paddingHorizontal: 18, height: 44 }}>
          <Pressable onPress={() => push("/contacts")} accessibilityRole="button" accessibilityLabel={t("contacts.title")} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
            <Icon name="search" size={22} color="on-primary" />
          </Pressable>
          <View style={{ flex: 1 }} />
          <Txt v="title" weight={700} color="on-primary" style={{ fontSize: 21 }}>{t("chats.header")}</Txt>
        </View>
        <RoomPreview
          online={room.data?.group.onlineCount}
          last={room.data ? room.data.group.lastMessage : undefined}
          unread={room.data?.group.unreadCount ?? 0}
          myId={myId}
          offers={shown}
          forMe={forMe}
          onOpen={() => push("/room")}
          onOffer={(id) => push({ pathname: "/room", params: { offer: id } })}
        />
      </View>
      {/* The page turns white under the head, and his conversations carry on from there. */}
      <View style={{ flex: 1, backgroundColor: v2.color.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -16, paddingTop: 16 }}>
      {/* The heading leads the row in whichever direction the language reads: right in Arabic, so
          it cannot end up behind the chips. */}
      <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
        <Txt v="label" weight={700} style={{ flex: 1, color: v2.color.ink, fontSize: 17, textAlign: rtl ? "right" : "left" }}>{t("chats.heading")}</Txt>
        <Chip label={t("chats.all")} on={!unreadOnly} onPress={() => setUnreadOnly(false)} />
        <Chip label={t("chats.unread")} on={unreadOnly} count={q.data?.unreadTotal || undefined} onPress={() => setUnreadOnly(true)} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : <NoChats />}
        renderItem={({ item }) => <Row chat={item} lang={lang} onLongPress={() => setSheetFor(item)} />}
      />
      </View>
      <ChatActions
        chat={sheetFor}
        onClose={() => setSheetFor(null)}
        onDelete={(chat) => { setSheetFor(null); confirmHide(chat); }}
        onPin={(chat) => {
          setSheetFor(null);
          void chats.pin(chat.id, !chat.pinned).then(() => q.refetch()).catch((e) => Alert.alert(t("chats.actionFailed"), String((e as any)?.code ?? (e as any)?.message ?? "")));
        }}
        onMute={(chat) => {
          setSheetFor(null);
          void chats.mute(chat.id, !chat.muted).then(() => q.refetch()).catch((e) => Alert.alert(t("chats.actionFailed"), String((e as any)?.code ?? (e as any)?.message ?? "")));
        }}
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
 * The room, previewed from outside: who is in it now, the offers on the board as a strip he can
 * swipe, and how many of the open ones are on the models he follows. Everything on it is read,
 * never invented - the room itself is the only place anything is posted.
 */
const TICKET_W = 156;
const NOTCH = 16;
/** badge 22 + name 36 + specs 17, the gaps and the padding, with room to spare. */
const TICKET_BODY = 108;

function RoomPreview({ online, last, unread, myId, offers, forMe, onOpen, onOffer }: {
  online?: number; /** undefined while loading or from a server that does not send it yet. */ last?: GroupMessage | null; unread: number; myId?: string; offers: MarketPost[]; forMe: number; onOpen: () => void; onOffer: (id: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const rtl = lang === "ar";
  const [rowPressed, setRowPressed] = useState(false);
  const sender = last ? (last.sender?.id && last.sender.id === myId ? t("v2.you") : last.sender?.name ?? t("market.merchant")) : null;
  const said = last ? (last.deleted ? t("chat.deleted") : previewText(last.body || (last.attachments[0]?.kind === "audio" ? "[voice]" : last.attachments.length ? "[image]" : ""), t)) : "";
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, borderRadius: 22, backgroundColor: CARD_BG, overflow: "hidden" }}>
      {/* The room reads like a group chat at the top of the list: its name and who is in it, what
          was said last and by whom, the time, and how many messages came in since he looked. The
          whole row opens the room. */}
      <Pressable onPress={onOpen} onPressIn={() => setRowPressed(true)} onPressOut={() => setRowPressed(false)} accessibilityRole="button" accessibilityLabel={t("chats.enterRoom")}>
        <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, backgroundColor: rowPressed ? "rgba(255,255,255,0.06)" : "transparent" }}>
          <View style={{ width: 46, height: 46, borderRadius: 14, flexShrink: 0, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center" }}>
            <Icon name="bag" size={22} tint={v2.color.onAccent} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "baseline", gap: 8, minWidth: 0 }}>
              <Txt v="label" weight={700} color="on-primary" style={{ fontSize: 16, flexShrink: 0 }}>{t("market.roomTitle")}</Txt>
              <Txt v="caption" color="on-primary-muted" numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 12, textAlign: rtl ? "right" : "left" }}>
                {t("market.roomOnline", { n: online ?? 0, count: online ?? 0 })}
              </Txt>
            </View>
            {last ? (
              <Txt v="body-sm" numberOfLines={1} style={{ color: unread ? "#ffffff" : "#c9d3e1", fontWeight: unread ? "600" : "400", textAlign: rtl ? "right" : "left" }}>
                <Txt v="body-sm" weight={700} style={{ color: v2.color.accent }}>{sender}: </Txt>
                {said}
              </Txt>
            ) : last === null ? (
              <Txt v="body-sm" numberOfLines={1} style={{ color: "#c9d3e1", textAlign: rtl ? "right" : "left" }}>{t("v2.roomQuiet")}</Txt>
            ) : null}
          </View>
          <View style={{ alignItems: "flex-end", gap: 6, flexShrink: 0 }}>
            {last ? <Txt v="caption" weight={unread ? 700 : 400} ltr style={{ color: unread ? v2.color.accent : "#c9d3e1", fontSize: 12 }}>{isToday(last.createdAt) ? clock(last.createdAt) : ago(last.createdAt, lang)}</Txt> : null}
            {unread > 0 ? (
              <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: v2.color.accent, alignItems: "center", justifyContent: "center" }}>
                <Txt v="caption" weight={700} ltr style={{ color: v2.color.onAccent, fontSize: 12, lineHeight: 16 }}>{unread > 99 ? "99+" : String(unread)}</Txt>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>

      {/* The offers on the board as tickets; each one opens the room on that offer. */}
      {offers.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 14, gap: 10, paddingBottom: forMe > 0 ? 10 : 14 }}
        >
          {offers.map((post) => <TicketCard key={post.id} post={post} rtl={rtl} onPress={() => onOffer(post.id)} />)}
        </ScrollView>
      ) : null}

      {forMe > 0 ? (
        <Pressable onPress={onOpen} style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingBottom: 14 }}>
          <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: "rgba(242,165,26,0.18)", alignItems: "center", justifyContent: "center" }}>
            <Txt v="caption" weight={700} ltr style={{ color: v2.color.accent, fontSize: 12, lineHeight: 16 }}>{String(forMe)}</Txt>
          </View>
          <Txt v="caption" weight={600} color="on-primary" numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 12.5, textAlign: rtl ? "right" : "left" }}>{t("chats.newForMe")}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The card's own colour, so the perforation can be cut with the same paint instead of a guess. */
const CARD_BG = "#2c476c";

/**
 * One offer as a ticket: the white body with its badge, the model and what it holds, and the price
 * on the amber strip below, with the two notches the frame cuts where the white meets the amber.
 */
function TicketCard({ post, rtl, onPress }: { post: MarketPost; rtl: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const sale = post.type === "sale";
  const pieces = post.quantity === 1 ? t("chat.piecesOne") : t("chat.pieces", { count: post.quantity });
  const [pressed, setPressed] = useState(false);
  // The card's look sits on a plain View inside a Pressable with a static style: on the phone a
  // Pressable's style function can be dropped, which left the ticket with no white body at all.
  return (
    <Pressable onPress={onPress} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} accessibilityRole="button" accessibilityLabel={`${post.brand} ${post.model}`} style={{ width: TICKET_W }}>
    <View style={{ width: TICKET_W, borderRadius: 16, backgroundColor: v2.color.card, overflow: "hidden", opacity: pressed ? 0.9 : 1 }}>
      {/* Every line has its own height and line count, so a bigger system font or a two-line name
          cannot push the specs under the amber strip: the body is always tall enough for all of it. */}
      <View style={{ height: TICKET_BODY, paddingTop: 10, paddingHorizontal: 10, gap: 4 }}>
        <View style={{ alignItems: rtl ? "flex-end" : "flex-start" }}>
          <View style={{ paddingHorizontal: 9, height: 22, borderRadius: 8, backgroundColor: sale ? "#dff2e6" : "#e6e9f7", alignItems: "center", justifyContent: "center" }}>
            <Txt v="caption" weight={700} numberOfLines={1} style={{ color: sale ? "#1f7a43" : "#4a4f9c", fontSize: 11.5, lineHeight: 16 }}>{sale ? t("chats.badgeSale") : t("chats.badgeWanted")}</Txt>
          </View>
        </View>
        <Txt v="label" weight={700} ltr numberOfLines={2} style={{ color: v2.color.ink, fontSize: 13, lineHeight: 18, height: 36, textAlign: "center" }}>{post.brand} {post.model}</Txt>
        {/* Storage and pieces as two pieces of text, so the Latin «256GB» and the Arabic «2 قطع»
            each keep their own order instead of being mixed into one line. */}
        <View style={{ direction: rtl ? "rtl" : "ltr", flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6 }}>
          {post.storage ? <Txt v="caption" ltr numberOfLines={1} style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 17 }}>{post.storage}</Txt> : null}
          {post.storage && post.quantity ? <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: v2.color.border }} /> : null}
          {post.quantity ? <Txt v="caption" numberOfLines={1} style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 17 }}>{pieces}</Txt> : null}
        </View>
      </View>
      <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: v2.color.accent, height: 42 }}>
        <Txt v="label" weight={700} ltr style={{ color: v2.color.onAccent, fontSize: 17, lineHeight: 24 }}>{money(post.price)}</Txt>
        <Txt v="caption" weight={600} style={{ color: v2.color.onAccent, fontSize: 11, lineHeight: 16 }}>{t("common.currency")}</Txt>
      </View>
      {/* The perforation: two circles of the card's colour, half outside each edge, clipped by the
          card itself so what is left is a notch exactly where the white meets the amber. */}
      <View pointerEvents="none" style={{ position: "absolute", left: -NOTCH / 2, top: TICKET_BODY - NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: CARD_BG }} />
      <View pointerEvents="none" style={{ position: "absolute", right: -NOTCH / 2, top: TICKET_BODY - NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: CARD_BG }} />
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
        <Button kind="primary" icon="bag" label={t("chats.emptyCta")} onPress={() => push("/room")} full />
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

function Row({ chat, lang, onLongPress }: { chat: Chat; lang: "ar" | "en"; onLongPress?: () => void }) {
  const { t } = useTranslation();
  const name = contactNameFor(chat.counterpart?.id) ?? chat.counterpart?.name ?? t("market.merchant");
  const post = typeof chat.post === "object" && chat.post ? chat.post : null;
  const at = chat.lastMessage?.at;
  const unread = chat.unreadCount > 0;
  const rtl = lang === "ar";
  return (
    <Pressable
      onPress={() => push({ pathname: "/chat/[id]", params: { id: chat.id } })}
      onLongPress={onLongPress}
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
            {/* A pinned or muted chat says so on the row, quietly, before the time. */}
            {chat.pinned ? <Icon name="pin" size={13} color="ink-muted" /> : null}
            {chat.muted ? <Icon name="bell-off" size={13} color="ink-muted" /> : null}
          </View>
          {post ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 }}>
              <Txt v="caption" color="primary" numberOfLines={1} style={{ flexShrink: 1 }}>{t("chat.about")} {post.brand} {post.model}</Txt>
              {/* What became of the offer, before he opens the thread. */}
              {post.status === "closed" ? <SoldTag /> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
            <Txt v="body-sm" color="ink-muted" style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{previewText(chat.lastMessage?.preview, t)}</Txt>
          </View>
        </View>
        {/* The time, and under it how much of the thread he has not read. */}
        <View style={{ alignItems: "flex-end", gap: 6, flexShrink: 0, paddingTop: 2 }}>
          {at ? <Txt v="caption" color={unread ? "primary" : "ink-muted"} weight={unread ? 600 : 400} ltr>{isToday(at) ? clock(at) : ago(at, lang)}</Txt> : null}
          {unread ? (
            <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
              <Txt v="caption" weight={700} color="on-accent" ltr style={{ fontSize: 12, lineHeight: 16 }}>{String(chat.unreadCount)}</Txt>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/**
 * What a long press on a chat offers: three round buttons and no words. Delete takes it off my
 * list, mute stops it alerting me, pin keeps it at the top. The words live in the accessibility
 * labels so a screen reader still says what each one does.
 */
function ChatActions({
  chat, onClose, onDelete, onPin, onMute,
}: {
  chat: Chat | null;
  onClose: () => void;
  onDelete: (chat: Chat) => void;
  onPin: (chat: Chat) => void;
  onMute: (chat: Chat) => void;
}) {
  const { t } = useTranslation();
  if (!chat) return null;
  // The state decides the button: a pinned chat offers unpin, a muted one offers unmute, and
  // the icon changes with it so the sheet never looks like it did nothing.
  const actions: { key: string; icon: "x" | "bell" | "bell-off" | "pin" | "minus"; label: string; on: boolean; tone?: "danger"; run: () => void }[] = [
    { key: "delete", icon: "x", label: t("chats.delete"), on: false, tone: "danger", run: () => onDelete(chat) },
    { key: "mute", icon: chat.muted ? "bell" : "bell-off", label: chat.muted ? t("chats.unmute") : t("chats.mute"), on: !!chat.muted, run: () => onMute(chat) },
    { key: "pin", icon: chat.pinned ? "minus" : "pin", label: chat.pinned ? t("chats.unpin") : t("chats.pin"), on: !!chat.pinned, run: () => onPin(chat) },
  ];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim, alignItems: "center", justifyContent: "center" }} onPress={onClose}>
        <View style={{ flexDirection: "row", gap: 14, padding: 18, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.pop }}>
          {actions.map((a) => (
            <Pressable
              key={a.key}
              onPress={a.run}
              accessibilityRole="button"
              accessibilityLabel={a.label}
              style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", borderWidth: a.on ? 2 : 0, borderColor: colors.primary, backgroundColor: a.tone === "danger" ? colors["danger-soft"] : colors["primary-soft"] }}
            >
              <Icon name={a.icon} size={22} color={a.tone === "danger" ? "danger" : "primary"} />
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}
