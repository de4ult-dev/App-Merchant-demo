import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { useQuery } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { back, push, replace } from "../lib/nav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { markRoomSeen } from "../features/market/seen";
import { useTranslation } from "react-i18next";

import { ApiError, apiHost, errorTag } from "../api/client";
import { group, legal, market, PickedImage, uploads } from "../api/endpoints";
import { preparePhoto, readBase64 } from "../lib/media";
import type { GroupMessage, MarketPost } from "../api/types";
import { PhotoEditor } from "../features/chat/PhotoEditor";
import { useKeyboardLift,  Bubble, Composer, DayDivider, makeQuote } from "../features/chat/ui";
import { ComingSoon } from "../features/ComingSoon";
import { openPostChat, useShareQueue } from "../features/market/actions";
import { RoomOfferCard } from "../features/market/PostCard";
import { isToday, isYesterday, money } from "../lib/format";
import { emitAck, newClientId, useRoom, useSocketEvent } from "../realtime/socket";
import { useAuth } from "../state/auth";
import { colors, radius, shadow } from "../theme";
import { v2 } from "../theme/v2";
import { ChevronForward, Icon, IconName } from "../ui/Icon";
import { AuthImage } from "../ui/AuthImage";
import { IconButton } from "../ui/kit";
import { Txt } from "../ui/Txt";

/** Offers per page on the board: they are tall cards, so twenty is about ten screens of them. */
const POSTS_PER_PAGE = 20;

type Item =
  | { kind: "msg"; at: string; key: string; msg: GroupMessage & { pending?: boolean; clientId?: string } }
  | { kind: "post"; at: string; key: string; post: MarketPost }
  | { kind: "day"; at: string; key: string; label: string };

/**
 * Screen 04 · The general market room: chat and trade posts in one timeline, WhatsApp-style.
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
  const { t, i18n } = useTranslation();
  const rtl = i18n.language === "ar";
  const insets = useSafeAreaInsets();
  const me = useAuth((s) => s.user);
  const myName = useAuth((s) => s.merchant?.merchant.displayName) ?? me?.name ?? "";

  const info = useQuery({ queryKey: ["group", "info"], queryFn: group.info, refetchInterval: 60_000 });
  const openCount = useQuery({ queryKey: ["market", "open-count"], queryFn: () => market.list({ type: "all", limit: 1 }) });
  const posts = useQuery({ queryKey: ["market", "room-posts"], queryFn: () => market.list({ type: "all", status: "all", limit: POSTS_PER_PAGE }), refetchInterval: 30_000 });
  // An offer the room has already shown keeps its place even if the feed stops returning it: a feed
  // that lists open offers only would drop a sold one before it could draw as the stamped ticket.
  // Whatever leaves the feed is re-read by id, so the card still comes from the server and not from
  // a stale copy, and it leaves when the room is opened again.
  const shown = useRef<Map<string, MarketPost>>(new Map());
  const [kept, setKept] = useState<MarketPost[]>([]);
  const feed = posts.data?.posts;
  useEffect(() => {
    if (!feed) return;
    for (const p of feed) shown.current.set(p.id, p);
  }, [feed]);
  const missingKey = useMemo(() => {
    if (!feed) return "";
    const ids = new Set(feed.map((p) => p.id));
    return [...shown.current.keys()].filter((id) => !ids.has(id)).sort().join(",");
  }, [feed]);
  useEffect(() => {
    if (!missingKey) {
      setKept((cur) => (cur.length ? [] : cur));
      return;
    }
    let alive = true;
    void Promise.all(missingKey.split(",").map((id) => market.get(id).then((r) => r.post).catch(() => null)))
      .then((rows) => { if (alive) setKept(rows.filter((p): p is MarketPost => !!p)); });
    return () => { alive = false; };
  }, [missingKey]);
  // The board pages: the query above is the newest page, and the pages under it are asked for by
  // the id of the oldest offer on screen. Scrolling up walks the whole board, so an offer keeps its
  // place whether it sold or not, instead of the room holding the newest thirty and no more.
  const [older, setOlder] = useState<MarketPost[]>([]);
  const [postsDone, setPostsDone] = useState(false);
  const loadingOlder = useRef(false);
  const roomPosts = useMemo(() => {
    const seen = new Set<string>();
    const out: MarketPost[] = [];
    for (const p of [...(feed ?? []), ...older, ...kept]) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
    }
    return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }, [feed, older, kept]);

  const loadOlderPosts = useCallback(async () => {
    if (postsDone || loadingOlder.current) return;
    const cursor = roomPosts[roomPosts.length - 1]?.id;
    if (!cursor) return;
    loadingOlder.current = true;
    try {
      const page = await market.list({ type: "all", status: "all", limit: POSTS_PER_PAGE, before: cursor });
      const known = new Set(roomPosts.map((p) => p.id));
      const fresh = page.posts.filter((p) => !known.has(p.id));
      // A backend that does not know `before` hands the newest page back again. Stop there and keep
      // what is drawn rather than ask forever for offers already on screen.
      if (!fresh.length) {
        setPostsDone(true);
        return;
      }
      setOlder((cur) => [...cur, ...fresh]);
      if (page.posts.length < POSTS_PER_PAGE) setPostsDone(true);
    } catch {
      // Keep what is drawn; the next scroll up tries again.
    } finally {
      loadingOlder.current = false;
    }
  }, [roomPosts, postsDone]);
  const rules = useQuery({ queryKey: ["legal", "market-rules"], queryFn: legal.marketRules });

  const [messages, setMessages] = useState<(GroupMessage & { pending?: boolean; clientId?: string })[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [typing, setTyping] = useState<string | null>(null);
  const [reply, setReply] = useState<{ id?: string; name: string; text: string } | null>(null);
  const [menuFor, setMenuFor] = useState<Item | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  // When a tap on the attach sheet opens a screen, the sheet must be gone at once: its slide would
  // otherwise play on top of the screen that is coming in, and the tap reads as a pause.
  const [attachInstant, setAttachInstant] = useState(false);
  const [attachment, setAttachment] = useState<PickedImage | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);
  /** What the room is showing: everything, the offers only, or one kind of offer. */
  const [filter, setFilter] = useState<"all" | "sale" | "wanted">("all");
  /** A photo on the editor's table, before it becomes the attachment. */
  const [editing, setEditing] = useState<PickedImage | null>(null);

  // First visit: the market rules (screen 29) must be accepted before writing.
  // Opening the room is what makes the offers in it seen.
  useEffect(() => { void markRoomSeen(); }, []);

  useEffect(() => {
    if (rules.data && !rules.data.accepted) push("/rules");
  }, [rules.data]);

  const historyBusy = useRef(false);
  const lastCursor = useRef<string | null>(null);
  const loadHistory = useCallback(async (before?: string) => {
    if (historyBusy.current) return;
    // The same cursor coming back twice means there is nothing older: stop asking, or the room
    // would keep requesting the same page for as long as the reader stays near the top.
    if (before && lastCursor.current === before) {
      setHasMore(false);
      return;
    }
    historyBusy.current = true;
    try {
      const h = await group.history(before).catch(() => null);
      if (h) {
        if (before && h.messages.length) lastCursor.current = before;
        setMessages((cur) => (before ? [...h.messages, ...cur] : h.messages));
        setHasMore(h.hasMore);
      }
    } finally {
      historyBusy.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let alive = true;
    group.history().then(
      (h) => {
        if (!alive) return;
        setMessages(h.messages);
        setHasMore(h.hasMore);
        setLoading(false);
      },
      () => alive && setLoading(false),
    );
    return () => {
      alive = false;
    };
  }, []);
  // Keyed on the stable refetch functions: `posts` and `openCount` are new objects every
  // render, which made this effect refetch on every render.
  const { refetch: refetchPosts } = posts;
  const { refetch: refetchOpen } = openCount;
  useFocusEffect(useCallback(() => { refetchPosts(); refetchOpen(); }, [refetchPosts, refetchOpen]));

  // Realtime: join the room, receive messages and typing.
  useRoom("group:join", "group:leave", {});
  /** My own message in the room, gone for everyone once I confirm. */
  async function deleteRoomMessage(id: string) {
    const mine = messages.some((m) => m.id === id && m.sender?.id === me?.id);
    try {
      await group.deleteMessage(id);
      // His own message leaves a marker for the room; someone else's just leaves his view.
      setMessages((cur) => (mine ? cur.map((m) => (m.id === id ? { ...m, body: "", attachments: [], deleted: true } : m)) : cur.filter((m) => m.id !== id)));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "NETWORK";
      setSendError(`${t("chat.deleteFailed")} (${code})`);
    }
  }

  useSocketEvent<{ message: GroupMessage }>("group:message", ({ message }) => {
    setMessages((cur) => {
      if (cur.some((m) => m.id === message.id)) return cur;
      // My own message coming back before the ack: drop its pending copy.
      const mine = message.sender?.id === me?.id;
      const withoutPending = mine ? cur.filter((m) => !(m.pending && m.body === message.body)) : cur;
      return [...withoutPending, message];
    });
  });
  // A message deleted by its sender, while the room is open on my phone.
  useSocketEvent<{ messageId: string }>("group:message:deleted", ({ messageId }) => {
    setMessages((cur) => cur.map((m) => (m.id === messageId ? { ...m, body: "", attachments: [], deleted: true } : m)));
  });
  useSocketEvent<{ userId: string; name: string }>("group:typing", ({ name }) => {
    setTyping(name || t("market.merchant"));
    setTimeout(() => setTyping(null), 3500);
  });

  // A phone shared from the search screen ("موبايل من الأسعار").
  const shared = useShareQueue((s) => s.text);
  useEffect(() => {
    if (shared) {
      useShareQueue.getState().set(null);
      send(shared);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared]);

  async function send(text: string) {
    const img = attachment;
    // A message belongs to the room, not to a filter: sending one shows the room again.
    setFilter("all");
    setReply(null);
    setSendError(null);
    setBusy(true);
    // A swipe reply carries the real message id; the long-press menu still writes the "> " line.
    const body = reply && !reply.id ? `${makeQuote(reply.name, reply.text)}\n${text}` : text;
    const clientId = newClientId();
    const local = img ? [{ key: `local-${clientId}`, url: img.uri, mimeType: img.type, size: 0, kind: "image" as const }] : [];
    const pending = { id: clientId, clientId, group: "merchant_group", sender: { id: me?.id ?? null, name: myName, role: "merchant" }, body, attachments: local, createdAt: new Date().toISOString(), pending: true };
    setMessages((cur) => [...cur, pending]);
    let stage: "upload" | "send" = "upload";
    try {
      let keys: string[] | undefined;
      if (img) {
        const up = await uploads.image(img);
        keys = [up.attachment.key];
      }
      stage = "send";
      const ack = await emitAck<GroupMessage>("group:message", { body, attachments: keys, clientId, replyTo: reply?.id });
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      setMessages((cur) => {
        const rest = cur.filter((m) => m.clientId !== clientId);
        return ack.message && !rest.some((m) => m.id === ack.message!.id) ? [...rest, ack.message] : rest;
      });
      setAttachment(null);
    } catch (e) {
      console.warn(`[market] ${stage} failed`, e);
      setMessages((cur) => cur.filter((m) => m.clientId !== clientId));
      const tag = errorTag(e);
      const tooBig = e instanceof ApiError && (e.status === 413 || e.code === "FILE_TOO_LARGE");
      const why = tooBig ? t("chat.imageTooBig") : stage === "upload" ? t("chat.imageFailed") : t("chat.sendFailed");
      setSendError(`${why} (${tag} · ${apiHost()})`);
    } finally {
      setBusy(false);
    }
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


  /** A recorded voice note in the market room: same path as a photo, with the audio endpoint. */
  async function sendVoice(file: { uri: string; name: string; type: string }) {
    setSendError(null);
    setBusy(true);
    const clientId = newClientId();
    const pending = { id: clientId, clientId, group: "merchant_group", sender: { id: me?.id ?? null, name: myName, role: "merchant" }, body: "", attachments: [{ key: `local-${clientId}`, url: file.uri, mimeType: file.type, size: 0, kind: "audio" as const }], createdAt: new Date().toISOString(), pending: true };
    setMessages((cur) => [...cur, pending]);
    let stage: "upload" | "send" = "upload";
    try {
      // A recording the app cannot read is its own failure: sending an empty body would come back as
      // a type refusal and hide the real reason.
      const bytes = await readBase64(file.uri);
      if (!bytes && Platform.OS !== "web") throw new ApiError(0, "RECORDING_EMPTY", "recording has no bytes");
      const up = await uploads.audio(bytes ? { ...file, base64: bytes } : file);
      stage = "send";
      const ack = await emitAck<GroupMessage>("group:message", { body: "", attachments: [up.attachment.key], clientId });
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      setMessages((cur) => {
        const rest = cur.filter((m) => m.clientId !== clientId);
        return ack.message && !rest.some((m) => m.id === ack.message!.id) ? [...rest, ack.message] : rest;
      });
    } catch (e) {
      console.warn(`[market] voice ${stage} failed`, e);
      setMessages((cur) => cur.filter((m) => m.clientId !== clientId));
      const tag = errorTag(e);
      const tooBig = e instanceof ApiError && (e.status === 413 || e.code === "FILE_TOO_LARGE");
      const why =
        e instanceof ApiError && e.code === "RECORDING_EMPTY"
          ? t("chat.recordingEmpty")
          : tooBig
            ? t("chat.imageTooBig")
            : stage === "upload"
              ? t("chat.voiceFailed")
              : t("chat.sendFailed");
      setSendError(`${why} (${tag} · ${apiHost()})`);
    } finally {
      setBusy(false);
    }
  }

  // One timeline: messages and posts by time, with day dividers. Newest last.
  const items = useMemo(() => {
    // The chips read the same timeline: «كلّه» is everything, «العروض بس» takes the messages out,
    // and the other two keep one kind of offer. Nothing is re-fetched - the room is one stream.
    const type = filter === "all" ? null : filter;
    const shownPosts = roomPosts.filter((p) => !type || p.type === type);
    const all: Item[] = [
      ...(filter === "all" ? messages.map((m) => ({ kind: "msg" as const, at: m.createdAt, key: `m-${m.id}`, msg: m })) : []),
      ...shownPosts.map((p) => ({ kind: "post" as const, at: p.createdAt, key: `p-${p.id}`, post: p })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    const out: Item[] = [];
    let lastDay = "";
    for (const it of all) {
      const day = new Date(it.at).toDateString();
      if (day !== lastDay) {
        lastDay = day;
        out.push({ kind: "day", at: it.at, key: `d-${day}`, label: isToday(it.at) ? t("common.today") : isYesterday(it.at) ? t("common.yesterday") : new Date(it.at).toLocaleDateString() });
      }
      out.push(it);
    }
    return out.reverse(); // the list is inverted
  }, [messages, roomPosts, t, filter]);

  /**
   * One page ahead, fetched while the reader is still a screen away from the top. The timeline is
   * one line of two streams, so the page to fetch is the one that owns the older edge: whichever of
   * the oldest message and the oldest offer is older is the stream the timeline is missing.
   */
  const prefetchOlder = useCallback(() => {
    const oldestMessage = messages[0]?.createdAt;
    const oldestPost = roomPosts[roomPosts.length - 1]?.createdAt;
    const canMessages = hasMore && !!oldestMessage;
    const canPosts = !postsDone && !!oldestPost;
    if (!canMessages && !canPosts) return;
    if (canPosts && (!canMessages || String(oldestPost) <= String(oldestMessage))) void loadOlderPosts();
    else if (canMessages && messages[0]) void loadHistory(messages[0].id);
  }, [messages, roomPosts, hasMore, postsDone, loadOlderPosts, loadHistory]);

  const g = info.data?.group;
  /** «43 تاجر فاتحين دلوقتي»: the count the room itself reports, and whoever is typing over it. */
  // The count is spoken in the reader's own grammar: one trader, two traders, eleven traders.
  const online = g?.onlineCount ?? 0;
  const subtitle = typing ? `${typing} ${t("chat.typing")}` : t("market.roomOnline", { count: online, n: online.toLocaleString("en-US") });
  const chips: { key: "all" | "sale" | "wanted"; label: string }[] = [
    { key: "all", label: t("market.roomAll") },
    { key: "sale", label: t("market.roomSale") },
    { key: "wanted", label: t("market.roomWanted") },
  ];
  const canGoBack = () => router.canGoBack();
  // Tapping a quote in the room goes to the message it answers, and flashes it.
  const kbLift = useKeyboardLift();
  const listRef = useRef<FlatList<Item>>(null);
  // The list is inverted, so the newest message is offset 0: when the keyboard opens the timeline
  // goes back down to it instead of sitting behind the composer.
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => show.remove();
  }, []);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const jumpToMessage = useCallback(
    (messageId: string) => {
      const index = items.findIndex((i) => i.kind === "msg" && i.msg.id === messageId);
      if (index < 0) return;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      // The first scroll is an estimate from the average row height; each pass measures the target
      // and the next pass lands on it exactly.
      let attempt = 0;
      const go = () => {
        listRef.current?.scrollToIndex({ index, animated: attempt === 0, viewPosition: 0.5 });
        attempt += 1;
        if (attempt < 4) timers.current.push(setTimeout(go, 260));
      };
      go();
      timers.current.push(setTimeout(() => setHighlightId(messageId), 820));
      timers.current.push(setTimeout(() => setHighlightId(null), 2600));
    },
    [items],
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors["surface-chat"] , paddingBottom: kbLift }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={0}>
      {/* RoomHeader: white, the room's name with how many merchants are in it right now, and the
          way into the offers search. The chips under it read the timeline; the frame draws no
          overflow menu, so the rules keep the entry the first-visit push gives them until he picks
          where they live. */}
      <View style={{ backgroundColor: v2.color.card, paddingTop: insets.top + 4, borderBottomWidth: 1, borderBottomColor: v2.color.border }}>
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 }}>
          {(rtl
            ? [
                <Pressable key="search" onPress={() => push({ pathname: "/offers", params: { focus: "1" } })} accessibilityRole="button" accessibilityLabel={t("offers.title")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="search" size={21} tint={v2.color.ink} />
                </Pressable>,
                <Pressable key="who" onPress={() => push("/rules")} accessibilityRole="button" accessibilityLabel={t("rules.title")} style={{ flex: 1, minWidth: 0, alignItems: "flex-end" }}>
                  <Txt v="title" numberOfLines={1} style={{ color: v2.color.ink, fontSize: 20, lineHeight: 26 }}>{t("market.roomTitle")}</Txt>
                  <Txt v="caption" numberOfLines={1} style={{ color: v2.color.muted, fontSize: 12, lineHeight: 17 }}>{subtitle}</Txt>
                </Pressable>,
                <Pressable key="back" onPress={() => (canGoBack() ? back() : replace("/messages"))} accessibilityRole="button" accessibilityLabel={t("common.back")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="back" size={22} tint={v2.color.ink} />
                </Pressable>,
              ]
            : [
                <Pressable key="back" onPress={() => (canGoBack() ? back() : replace("/messages"))} accessibilityRole="button" accessibilityLabel={t("common.back")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="back" size={22} tint={v2.color.ink} />
                </Pressable>,
                <Pressable key="who" onPress={() => push("/rules")} accessibilityRole="button" accessibilityLabel={t("rules.title")} style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
                  <Txt v="title" numberOfLines={1} style={{ color: v2.color.ink, fontSize: 20, lineHeight: 26 }}>{t("market.roomTitle")}</Txt>
                  <Txt v="caption" numberOfLines={1} style={{ color: v2.color.muted, fontSize: 12, lineHeight: 17 }}>{subtitle}</Txt>
                </Pressable>,
                <Pressable key="search" onPress={() => push({ pathname: "/offers", params: { focus: "1" } })} accessibilityRole="button" accessibilityLabel={t("offers.title")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="search" size={21} tint={v2.color.ink} />
                </Pressable>,
              ])}
        </View>
        {/* Pinned left-to-right with the order written per language: the row reads the same in
            every state, and only the fill moves when he picks another chip. */}
        <View style={{ direction: "ltr", flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 2, paddingBottom: 10, justifyContent: rtl ? "flex-end" : "flex-start" }}>
          {(rtl ? [...chips].reverse() : chips).map((c) => {
            const on = filter === c.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => setFilter(c.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={c.label}
                style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: on ? v2.color.primary : v2.color.sunken }}
              >
                <Txt v="caption" weight={on ? 700 : 600} style={{ color: on ? v2.color.card : v2.color.ink, fontSize: 13, lineHeight: 18 }}>{c.label}</Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        ref={listRef}
        inverted
        data={items}
        keyExtractor={(i) => i.key}
        contentContainerStyle={{ paddingVertical: 8 }}
        onEndReached={prefetchOlder}
        onEndReachedThreshold={1.2}
        // The second trigger: a long page can still leave the reader travelling for a while, so the
        // next page starts loading at 60 percent of the way up and is merged before it is reached.
        onScroll={(event) => {
          const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
          const travel = contentSize.height - layoutMeasurement.height;
          if (travel > 0 && contentOffset.y > travel * 0.6) prefetchOlder();
        }}
        scrollEventThrottle={200}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
          setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 }), 140);
        }}
        ListFooterComponent={loading ? <Txt v="caption" color="ink-muted" align="center">…</Txt> : undefined}
        renderItem={({ item }) => {
          if (item.kind === "day") return <DayDivider label={item.label} />;
          if (item.kind === "post") {
            return (
              <View style={{ paddingHorizontal: 10, marginVertical: 4, alignItems: item.post.isMine ? "flex-end" : "flex-start" }}>
                <View style={{ width: 300, maxWidth: "100%" }}>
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
                </View>
              </View>
            );
          }
          const m = item.msg;
          if (m.deleted) {
            return (
              <View style={{ alignItems: "center", paddingVertical: 6 }}>
                <Txt v="caption" color="ink-subtle">{t("chat.deleted")}</Txt>
              </View>
            );
          }
          return (
            <Bubble
              mine={m.sender?.id === me?.id}
              invert
              showName
              senderId={m.sender?.id}
              senderName={m.sender?.name ?? t("market.merchant")}
              body={m.body}
              attachments={m.attachments}
              at={m.createdAt}
              pending={m.pending}
              onPressImage={setViewer}
              onLongPress={() => setMenuFor(item)}
              replyTo={m.replyTo}
              onPressReply={jumpToMessage}
              highlight={highlightId === m.id}
              onSwipeReply={() =>
                setReply({
                  id: m.id,
                  name: m.sender?.name ?? t("market.merchant"),
                  text: m.body || (m.attachments.some((a) => a.kind === "audio") ? t("chats.voice") : t("chats.photo")),
                })
              }
            />
          );
        }}
      />

      <Composer
        variant="room"
        placeholder={t("market.composer")}
        onSend={send}
        onPlus={() => { setAttachInstant(false); setAttachOpen(true); }}
        onEditAttachment={attachment ? () => setEditing(attachment) : undefined}
        onTyping={() => {
          // The moment he writes, the offers-only view steps aside for the room he is writing in.
          setFilter("all");
          getTypingEmit();
        }}
        reply={reply}
        onCancelReply={() => setReply(null)}
        attachment={attachment}
        onClearAttachment={() => setAttachment(null)}
        error={sendError}
        busy={busy}
        onVoice={(file) => { void sendVoice(file); }}
        onError={setSendError}
      />
      <ImageViewer url={viewer} onClose={() => setViewer(null)} />
      <PhotoEditor
        photo={editing}
        onCancel={() => { setAttachment(editing); setEditing(null); }}
        onDone={(photo) => { setAttachment(photo); setEditing(null); }}
      />

      <AttachSheet
        instant={attachInstant}
        open={attachOpen}
        onClose={() => setAttachOpen(false)}
        onPick={(what) => {
          if (what === "sale" || what === "wanted") setAttachInstant(true);
          setAttachOpen(false);
          if (what === "sale" || what === "wanted") push({ pathname: "/post/new", params: { type: what } });
          else if (what === "phone") push({ pathname: "/search", params: { pick: "share" } });
          else void pickImage(what === "camera");
        }}
      />
      <MessageMenu
        item={menuFor}
        myId={me?.id}
        onClose={() => setMenuFor(null)}
        onReply={(name, text) => setReply({ name, text })}
        onDelete={(id) => { void deleteRoomMessage(id); }}
      />
    </KeyboardAvoidingView>
  );
}

function getTypingEmit() {
  emitAck("group:typing", {}, 1000).catch(() => undefined);
}

// ---------------------------------------------------------------- Screen 21 · Attach sheet
type AttachChoice = "sale" | "wanted" | "phone" | "photo" | "camera";
function AttachSheet({ open, instant, onClose, onPick }: { open: boolean; instant?: boolean; onClose: () => void; onPick: (c: AttachChoice) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const items: { c: AttachChoice; icon: IconName; label: string; tone: "sale" | "wanted" | "n" }[] = [
    { c: "sale", icon: "tag", label: t("attach.sale"), tone: "sale" },
    { c: "wanted", icon: "search", label: t("attach.wanted"), tone: "wanted" },
    { c: "phone", icon: "mobile", label: t("attach.phone"), tone: "n" },
    { c: "photo", icon: "image", label: t("attach.photo"), tone: "n" },
    { c: "camera", icon: "camera", label: t("attach.camera"), tone: "n" },
  ];
  return (
    <Modal visible={open} transparent animationType={instant ? "none" : "slide"} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: 16, paddingBottom: insets.bottom + 16, gap: 16, ...shadow.sheet }}>
        <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: colors["border-strong"] }} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 16 }}>
          {items.map((i) => (
            <Pressable key={i.c} onPress={() => onPick(i.c)} style={{ width: "33.33%", alignItems: "center", gap: 6 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: i.tone === "sale" ? colors.accent : i.tone === "wanted" ? colors.primary : colors["surface-sunken"] }}>
                <Icon name={i.icon} color={i.tone === "sale" ? "on-accent" : i.tone === "wanted" ? "on-primary" : "ink"} />
              </View>
              <Txt v="caption" align="center">{i.label}</Txt>
            </Pressable>
          ))}
        </View>
        <Txt v="caption" color="ink-muted" align="center">{t("attach.hint")}</Txt>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------- Screen 22 · Long-press menu
function MessageMenu({ item, myId, onClose, onReply, onDelete }: { item: Item | null; myId?: string; onClose: () => void; onReply: (name: string, text: string) => void; onDelete: (id: string) => void }) {
  const { t } = useTranslation();
  if (!item || item.kind === "day") return null;
  const post = item.kind === "post" ? item.post : null;
  const msg = item.kind === "msg" ? item.msg : null;
  const mine = post ? post.isMine : msg?.sender?.id === myId;
  const name = post ? post.seller?.displayName ?? t("market.merchant") : msg?.sender?.name ?? t("market.merchant");
  const text = post ? `${post.brand} ${post.model} · ${money(post.price)} ${t("common.currency")}` : msg?.body.replace(/^> .*\n/, "") ?? "";

  const rows: { icon: IconName; label: string; run: () => void; show: boolean }[] = [
    { icon: "reply", label: t("menu.reply"), run: () => onReply(name, text), show: true },
    { icon: "chat", label: t("menu.replyPrivately"), run: () => post && openPostChat(post.id), show: !!post && !mine && post.status === "open" },
    { icon: "copy", label: t("menu.copy"), run: () => Clipboard.setStringAsync(text), show: !!text },
    { icon: "x", label: mine ? t("menu.delete") : t("menu.hide"), run: () => msg && onDelete(msg.id), show: !!msg },
    { icon: "x", label: t("menu.close"), run: () => post && push({ pathname: "/close/[id]", params: { id: post.id } }), show: !!post && mine && post.status === "open" },
  ];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: "center", padding: 24 }} onPress={onClose}>
        <View style={{ backgroundColor: colors["bubble-in"], borderRadius: radius.lg, padding: 12, marginBottom: 12, ...shadow.pop }}>
          <Txt v="caption" weight={600} color="primary">{name}</Txt>
          <Txt v="body" numberOfLines={4}>{text}</Txt>
        </View>
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden", ...shadow.pop }}>
          {rows.filter((r) => r.show).map((r, i, all) => (
            <Pressable key={r.label} onPress={() => { onClose(); r.run(); }} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 48, paddingHorizontal: 16, borderBottomWidth: i < all.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
              <Txt v="body">{r.label}</Txt>
              <Icon name={r.icon} size={20} color="ink-muted" />
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

/** Full-screen photo: tap anywhere to close. */
function ImageViewer({ url, onClose }: { url: string | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={!!url} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.94)", alignItems: "center", justifyContent: "center" }} onPress={onClose} accessibilityLabel="close image">
        {url ? <AuthImage url={url} width={width} maxHeight={Math.round(height * 0.8)} radius={0} /> : null}
      </Pressable>
    </Modal>
  );
}
