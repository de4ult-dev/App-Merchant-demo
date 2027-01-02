import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { push } from "../lib/nav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, Platform, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../api/client";
import { group, legal, market, PickedImage } from "../api/endpoints";
import { preparePhoto } from "../lib/media";
import type { GroupMessage, MarketPost } from "../api/types";
import { AttachSheet } from "../features/chat/AttachSheet";
import { Avatar } from "../features/chat/Avatar";
import { AVATAR, Bubble, DayDivider } from "../features/chat/Bubble";
import { ChatHeader, HeaderButton } from "../features/chat/ChatHeader";
import { Confirm, ConfirmDialog } from "../features/chat/ConfirmDialog";
import { ImageViewer } from "../features/chat/ImageViewer";
import { MenuAction, MessageMenu } from "../features/chat/MessageMenu";
import { PhotoEditor } from "../features/chat/PhotoEditor";
import { makeQuote, splitQuote } from "../features/chat/quote";
import { FlashCard } from "../features/chat/FlashCard";
import { ScrollToEnd, useAwayFromEnd } from "../features/chat/ScrollToEnd";
import { sendErrorText } from "../features/chat/sendError";
import { rowKey, ThreadMessage } from "../features/chat/thread";
import { useJump } from "../features/chat/useJump";
import { Draft, roomSource, useThread } from "../features/chat/useThread";
import { ThreadPage } from "../features/chat/ThreadPage";
import { Composer } from "../features/chat/ui";
import { markRoomRead, useRoomInfo } from "../features/chats/unread";
import { ComingSoon } from "../features/ComingSoon";
import { openPostChat, useShareQueue } from "../features/market/actions";
import { openBoard, roomPosts } from "../features/market/board";
import { RoomOfferCard } from "../features/market/PostCard";
import { DropIn } from "../features/room/DropIn";
import { useLatest } from "../lib/useLatest";
import { dateDMY, isToday, isYesterday } from "../lib/format";
import { priceText } from "../features/market/price";
import { emitAck, useOnline, useRoom, useSocketEvent } from "../realtime/socket";
import { useAuth } from "../state/auth";
import { dark } from "../theme/dark";
import { Icon } from "../ui/Icon";
import { Chip, Line } from "../ui/layout";

type RoomMessage = GroupMessage & ThreadMessage;

const NO_PAYLOAD = {};
const KEEP_PLACE = { minIndexForVisible: 0 };
/** Rows drawn before the screen appears: enough to fill a tall phone. */
const FIRST_ROWS = 12;

type Item =
  | { kind: "msg"; at: string; key: string; msg: RoomMessage; first: boolean }
  | { kind: "post"; at: string; key: string; post: MarketPost; first: boolean }
  | { kind: "day"; at: string; key: string; label: string };

/**
 * The general market room: chat and trade posts in one timeline, WhatsApp-style.
 *
 * It used to be the market tab. It is a conversation, so it lives where conversations live: the
 * first row of the messages list, and its own screen with no tab bar under it.
 */
export default function MarketRoom() {
  const { t } = useTranslation();
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  if (!approved) return <ComingSoon title={t("market.room")} icon="bag" needsApproval />;
  return <Room />;
}

function Room() {
  const { t } = useTranslation();
  const me = useAuth((s) => s.user);
  const myName = useAuth((s) => s.merchant?.merchant.displayName) ?? me?.name ?? "";
  /** Offer to scroll to, when opened from a ticket on the chats tab. */
  const { offer: focusOffer } = useLocalSearchParams<{ offer?: string }>();
  const [extraPost, setExtraPost] = useState<MarketPost | null>(null);

  const qc = useQueryClient();
  const info = useRoomInfo();
  const openCount = useQuery({ queryKey: ["market", "open-count"], queryFn: () => market.list({ type: "all", limit: 1 }) });
  const posts = useQuery({ ...roomPosts, refetchInterval: 30_000 });
  const rules = useQuery({ queryKey: ["legal", "market-rules"], queryFn: legal.marketRules });

  const thread = useThread<RoomMessage>(roomSource, () => { void markRoomRead(qc); });
  const { messages, loading, loadOlder, update } = thread;
  const [typing, setTyping] = useState<string | null>(null);
  const [reply, setReply] = useState<{ id?: string; name: string; text: string } | null>(null);
  const [menuFor, setMenuFor] = useState<Item | null>(null);
  const [ask, setAsk] = useState<Confirm | null>(null);
  const { away, onScroll } = useAwayFromEnd();
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachment, setAttachment] = useState<PickedImage | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  /** Which of the room's photos is open, by position. */
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const gallery = useMemo(
    () => messages.flatMap((m) => m.attachments.filter((a) => a.kind === "image" && a.url).map((a) => a.url as string)),
    [messages],
  );
  const galleryRef = useLatest(gallery);
  const openPhoto = useCallback((url: string) => setViewerAt(Math.max(0, galleryRef.current.indexOf(url))), [galleryRef]);
  /** What the room is showing: everything, the offers only, or one kind of offer. */
  const [filter, setFilter] = useState<"all" | "sale" | "wanted">("all");
  // Rows drop in one after another after a chip switch; rows that arrive later just appear.
  const [switchedAt, setSwitchedAt] = useState(0);
  const chooseFilter = useCallback((next: "all" | "sale" | "wanted") => {
    if (next === filter) return;
    setSwitchedAt(Date.now());
    setFilter(next);
  }, [filter]);
  /** A photo on the editor's table, before it becomes the attachment. */
  const [editing, setEditing] = useState<PickedImage | null>(null);

  // Read on open and on leave, so what was read in the room doesn't count as new.
  useEffect(() => {
    void markRoomRead(qc);
    return () => void markRoomRead(qc);
  }, [qc]);

  // First visit: the market rules must be accepted before writing.
  useEffect(() => {
    if (rules.data && !rules.data.accepted) push("/rules");
  }, [rules.data]);

  // Keyed on the stable refetch functions: `posts` and `openCount` are new objects every
  // render, which made this effect refetch on every render.
  const { refetch: refetchPosts } = posts;
  const { refetch: refetchOpen } = openCount;
  useFocusEffect(useCallback(() => { refetchPosts(); refetchOpen(); }, [refetchPosts, refetchOpen]));

  // Realtime: join the room, receive messages and typing.
  useRoom("group:join", null, NO_PAYLOAD);
  /** My own message in the room, gone for everyone once I confirm. */
  async function deleteRoomMessage(id: string) {
    const mine = messages.some((m) => m.id === id && m.sender?.id === me?.id);
    try {
      await group.deleteMessage(id);
      // Own message: deleted for everyone. Others': hidden for this user.
      update((cur) => (mine ? cur.map((m) => (m.id === id ? { ...m, body: "", attachments: [], deleted: true } : m)) : cur.filter((m) => m.id !== id)));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "NETWORK";
      setSendError(`${t("chat.deleteFailed")} (${code})`);
    }
  }

  // A message deleted by its sender, while the room is open on my phone.
  useSocketEvent<{ messageId: string }>("group:message:deleted", ({ messageId }) => {
    update((cur) => cur.map((m) => (m.id === messageId ? { ...m, body: "", attachments: [], deleted: true } : m)));
  });
  useSocketEvent<{ userId: string; name: string }>("group:typing", ({ name }) => {
    setTyping(name || t("market.merchant"));
    setTimeout(() => setTyping(null), 3500);
  });

  // A phone shared from the search screen.
  const shared = useShareQueue((s) => s.text);
  useEffect(() => {
    if (shared) {
      useShareQueue.getState().set(null);
      send(shared);
    }
    // Runs only when a new share arrives; `send` changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared]);

  function send(text: string) {
    // A message belongs to the room, not to a filter: sending one shows the room again.
    setFilter("all");
    // A swipe reply carries the real message id; the long-press menu still writes the "> " line.
    const body = reply && !reply.id ? `${makeQuote(reply.name, reply.text)}\n${text}` : text;
    submit({ body, images: attachment ? [attachment] : undefined, reply });
    setReply(null);
    setAttachment(null);
  }

  /** Shows the message, goes down to it, and says why if it did not go. */
  function submit(draft: Draft) {
    setSendError(null);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    thread.send(draft).catch((e) => setSendError(sendErrorText(e, t)));
  }

  function retry(message: RoomMessage) {
    setSendError(null);
    thread.retry(message).catch((e) => setSendError(sendErrorText(e, t)));
  }

  /** Photo or camera: ask for the permission, keep the pick, and send it with the next message. */
  async function pickImage(camera: boolean) {
    setAttachOpen(false);
    setSendError(null);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setSendError(t("chat.permission"));
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7, base64: true };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const picked = { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? null, width: a.width, height: a.height };
    // The photo goes to the editor first: crop it or write on it, or keep it as it is.
    setEditing(await preparePhoto(picked));
  }

  // One timeline: messages and posts by time, with day dividers. Newest last.
  const items = useMemo(() => {
    // Chips filter the loaded timeline client-side; nothing is re-fetched.
    const type = filter === "all" ? null : filter;
    const loaded = posts.data?.posts ?? [];
    // An older offer opened from the chats tab joins the timeline at its own time.
    const offers = extraPost && !loaded.some((p) => p.id === extraPost.id) ? [...loaded, extraPost] : loaded;
    const shownPosts = offers.filter((p) => !type || p.type === type);
    const all: Item[] = [
      ...(filter === "all" ? messages.map((m) => ({ kind: "msg" as const, at: m.createdAt, key: `m-${rowKey(m)}`, msg: m, first: true })) : []),
      ...shownPosts.map((p) => ({ kind: "post" as const, at: p.createdAt, key: `p-${p.id}`, post: p, first: true })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    const out: Item[] = [];
    let lastDay = "";
    let sender: string | null | undefined;
    for (const it of all) {
      const day = new Date(it.at).toDateString();
      if (day !== lastDay) {
        lastDay = day;
        sender = undefined;
        out.push({ kind: "day", at: it.at, key: `d-${day}`, label: isToday(it.at) ? t("common.today") : isYesterday(it.at) ? t("common.yesterday") : dateDMY(it.at) });
      }
      // A run is one sender's messages in a row; an offer card stands on its own.
      const from = it.kind === "msg" ? it.msg.sender?.id ?? null : undefined;
      out.push(it.kind === "day" ? it : { ...it, first: from === undefined || from !== sender });
      sender = from;
    }
    return out.reverse(); // the list is inverted
  }, [messages, posts.data, t, filter, extraPost]);

  const g = info.data?.group;
  /** Online count from the room, replaced by who is typing. */
  // The count is spoken in the reader's own grammar: one trader, two traders, eleven traders.
  const online = g?.onlineCount ?? 0;
  const connected = useOnline();
  const subtitle = !connected ? t("chat.connecting") : typing ? `${typing} ${t("chat.typing")}` : t("market.roomOnline", { count: online, n: online.toLocaleString("en-US") });
  const chips: { key: "all" | "sale" | "wanted"; label: string }[] = [
    { key: "all", label: t("market.roomAll") },
    { key: "sale", label: t("market.roomSale") },
    { key: "wanted", label: t("market.roomWanted") },
  ];
  const listRef = useRef<FlatList<Item>>(null);
  // The list is inverted, so the newest message is offset 0: when the keyboard opens the timeline
  // goes back down to it instead of sitting behind the composer.
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => show.remove();
  }, []);
  // The list is inverted and grows at the end, so rows are looked up when the jump happens.
  const itemsRef = useLatest(items);
  const { flashId, jump, place, onScrollToIndexFailed } = useJump(listRef, (id) =>
    itemsRef.current.findIndex((i) => (i.kind === "msg" && i.msg.id === id) || (i.kind === "post" && i.post.id === id)));

  // Opened on an offer: the list waits until the offer is in it, opens already on it, and only
  // then shows. An offer older than the loaded page comes from the chats tab's list, or the server.
  const [placed, setPlaced] = useState(!focusOffer);
  const loaded = posts.data?.posts;
  const missing = !!focusOffer && !!loaded && !loaded.some((p) => p.id === focusOffer) && extraPost?.id !== focusOffer;
  useEffect(() => {
    if (!missing || !focusOffer) return;
    let alive = true;
    const known = qc.getQueryData(openBoard.queryKey)?.posts.find((p) => p.id === focusOffer);
    (known ? Promise.resolve(known) : market.get(focusOffer).then(({ post: found }) => found)).then(
      (found) => { if (alive) setExtraPost(found); },
      () => { if (alive) setPlaced(true); },
    );
    return () => { alive = false; };
  }, [missing, focusOffer, qc]);
  const focusIndex = placed || !focusOffer ? -1 : items.findIndex((i) => i.kind === "post" && i.post.id === focusOffer);
  const showList = placed || (focusIndex >= 0 && !loading);
  // Every row up to the offer is drawn in the first pass, so its place is known at once.
  const firstRows = Math.max(FIRST_ROWS, focusIndex + 6);
  useEffect(() => {
    if (placed) return;
    // Never leave the room hidden, whatever happens to the offer.
    const giveUp = setTimeout(() => setPlaced(true), showList ? 1500 : 8000);
    return () => clearTimeout(giveUp);
  }, [placed, showList]);
  const placing = useRef(false);
  const onContentSizeChange = () => {
    if (placed || placing.current || !focusOffer) return;
    placing.current = true;
    place(focusOffer, () => setPlaced(true));
  };
  const snippet = (m: GroupMessage) => splitQuote(m.body).text || t(m.attachments.some((a) => a.kind === "audio") ? "chats.voice" : "chats.photo");

  /** What a long press offers on a message or on an offer card. */
  function menuOf(item: Item | null): { name: string; text: string; actions: MenuAction[] } {
    if (!item || item.kind === "day") return { name: "", text: "", actions: [] };
    if (item.kind === "post") {
      const { post } = item;
      const name = post.seller?.displayName ?? t("market.merchant");
      const text = `${post.brand} ${post.model} · ${priceText(t, post.price)}`;
      const live = post.status === "open";
      return {
        name,
        text,
        actions: [
          { icon: "reply", label: t("menu.reply"), run: () => setReply({ name, text }) },
          ...(live && !post.isMine ? [{ icon: "chat" as const, label: t("menu.replyPrivately"), run: () => { void openPostChat(post.id); } }] : []),
          { icon: "copy", label: t("menu.copy"), run: () => { void Clipboard.setStringAsync(text); } },
          ...(live && post.isMine ? [{ icon: "x" as const, label: t("menu.close"), danger: true, run: () => push({ pathname: "/close/[id]", params: { id: post.id } }) }] : []),
        ],
      };
    }
    const { msg } = item;
    if (msg.failed) {
      return {
        name: myName,
        text: snippet(msg),
        actions: [
          { icon: "refresh", label: t("chat.retry"), run: () => retry(msg) },
          { icon: "trash", label: t("menu.delete"), danger: true, run: () => thread.remove(msg.id) },
        ],
      };
    }
    const mine = msg.sender?.id === me?.id;
    const name = msg.sender?.name ?? t("market.merchant");
    const words = splitQuote(msg.body).text;
    return {
      name,
      text: snippet(msg),
      actions: [
        { icon: "reply", label: t("menu.reply"), run: () => setReply({ id: msg.id, name, text: snippet(msg) }) },
        ...(words ? [{ icon: "copy" as const, label: t("menu.copy"), run: () => { void Clipboard.setStringAsync(words); } }] : []),
        {
          icon: "trash",
          label: t(mine ? "menu.delete" : "menu.hide"),
          danger: true,
          run: () => setAsk({
            title: t(mine ? "chat.deleteTitle" : "chat.hideTitle"),
            body: t(mine ? "market.deleteBody" : "market.hideBody"),
            action: t("chat.delete"),
            run: () => { void deleteRoomMessage(msg.id); },
          }),
        },
      ],
    };
  }

  return (
    <ThreadPage>
      <ChatHeader
        avatar={<RoomAvatar />}
        title={t("market.roomTitle")}
        subtitle={subtitle}
        live={!!typing}
        onPress={() => push("/rules")}
        pressLabel={t("rules.title")}
        actions={<HeaderButton icon="search" label={t("offers.title")} onPress={() => push({ pathname: "/offers", params: { focus: "1" } })} />}
      >
        <Line gap={8} style={{ paddingHorizontal: 12, paddingBottom: 10 }}>
          {chips.map((c) => <Chip key={c.key} label={c.label} on={filter === c.key} onPress={() => chooseFilter(c.key)} />)}
        </Line>
      </ChatHeader>

      {showList ? null : <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator color={dark.muted} /></View>}
      {showList ? <FlatList
        ref={listRef}
        style={{ opacity: placed ? 1 : 0 }}
        onContentSizeChange={onContentSizeChange}
        initialNumToRender={firstRows}
        windowSize={11}
        // Reading older messages: new ones must not push them away.
        maintainVisibleContentPosition={away ? KEEP_PLACE : undefined}
        inverted
        data={items}
        keyExtractor={(i) => i.key}
        contentContainerStyle={{ paddingVertical: 8 }}
        onScroll={onScroll}
        scrollEventThrottle={100}
        onEndReached={() => { void loadOlder(); }}
        onEndReachedThreshold={0.3}
        onScrollToIndexFailed={onScrollToIndexFailed}
        ListFooterComponent={loading || thread.loadingOlder ? <ActivityIndicator color={dark.muted} style={{ paddingVertical: 12 }} /> : undefined}
        renderItem={({ item, index }) => (
          <DropIn index={index} switchedAt={switchedAt}>
          {(() => {
          if (item.kind === "day") return <DayDivider label={item.label} />;
          if (item.kind === "post") {
            return (
              <Line align="flex-start" gap={4} style={{ paddingHorizontal: 8, marginTop: 8, justifyContent: item.post.isMine ? "flex-end" : "flex-start" }}>
                {item.post.isMine ? null : <Avatar id={item.post.seller?.id} name={item.post.seller?.displayName ?? t("market.merchant")} size={AVATAR} />}
                <FlashCard on={flashId === item.post.id}>
                  <RoomOfferCard
                    post={item.post}
                    onPrivate={() => openPostChat(item.post.id)}
                    onReply={() => {
                      // Answering an offer is the way back to the whole room: the quote rides with
                      // the message, so the words are read in the room they belong to.
                      setFilter("all");
                      setReply({ name: item.post.seller?.displayName ?? t("market.merchant"), text: `${item.post.brand} ${item.post.model}` });
                    }}
                    onClose={() => push({ pathname: "/close/[id]", params: { id: item.post.id } })}
                    onLongPress={() => setMenuFor(item)}
                  />
                </FlashCard>
              </Line>
            );
          }
          const m = item.msg;
          return (
            <Bubble
              mine={m.sender?.id === me?.id}
              first={item.first}
              deleted={m.deleted}
              showName
              showAvatar
              senderId={m.sender?.id}
              senderName={m.sender?.name ?? t("market.merchant")}
              body={m.body}
              attachments={m.attachments}
              at={m.createdAt}
              pending={m.pending}
              failed={m.failed}
              onRetry={m.failed ? () => retry(m) : undefined}
              onPressImage={openPhoto}
              onLongPress={m.pending ? undefined : () => setMenuFor(item)}
              replyTo={m.replyTo}
              onPressReply={jump}
              highlight={flashId === m.id}
              onSwipeReply={m.pending || m.failed ? undefined : () => setReply({ id: m.id, name: m.sender?.name ?? t("market.merchant"), text: snippet(m) })}
            />
          );
          })()}
          </DropIn>
        )}
      /> : null}

      <ScrollToEnd visible={away} onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })} />
      <Composer
        // Short placeholder: the box is narrow next to the offer button.
        placeholder={t("market.roomComposer")}
        onSend={send}
        onPlus={() => setAttachOpen(true)}
        onCamera={() => { void pickImage(true); }}
        onOffer={() => push("/post/new")}
        onEditAttachment={attachment ? () => setEditing(attachment) : undefined}
        onTyping={() => {
          // Typing switches back from an offers-only filter.
          setFilter("all");
          getTypingEmit();
        }}
        reply={reply}
        onCancelReply={() => setReply(null)}
        attachment={attachment}
        onClearAttachment={() => setAttachment(null)}
        error={sendError}
        onVoice={(file) => submit({ audio: file })}
        onError={setSendError}
      />
      <ImageViewer urls={gallery} at={viewerAt} onChange={setViewerAt} onClose={() => setViewerAt(null)} />
      <PhotoEditor
        photo={editing}
        onCancel={() => { setAttachment(editing); setEditing(null); }}
        onDone={(photo) => { setAttachment(photo); setEditing(null); }}
      />

      <AttachSheet
        open={attachOpen}
        choices={["photo", "camera", "phone"]}
        hint={t("attach.chatHint")}
        onClose={() => setAttachOpen(false)}
        onPick={(what) => {
          setAttachOpen(false);
          if (what === "phone") push({ pathname: "/search", params: { pick: "share" } });
          else void pickImage(what === "camera");
        }}
      />
      <MessageMenu open={!!menuFor} {...menuOf(menuFor)} onClose={() => setMenuFor(null)} />
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </ThreadPage>
  );
}

function getTypingEmit() {
  emitAck("group:typing", {}, 1000).catch(() => undefined);
}

/** The room's picture: the brand's amber with a shopping bag. */
function RoomAvatar() {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: dark.accent, alignItems: "center", justifyContent: "center" }}>
      <Icon name="bag" size={20} tint={dark.onAccent} />
    </View>
  );
}
