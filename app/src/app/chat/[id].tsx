import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { push, replace, back } from "../../lib/nav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { ApiError, apiHost, errorTag } from "../../api/client";
import { chats, following, market, PickedImage, uploads } from "../../api/endpoints";
import { preparePhoto, readBase64 } from "../../lib/media";
import { contactNameFor, loadContactMap } from "../../features/contacts/store";
import type { ChatMessage } from "../../api/types";
import { PhotoEditor } from "../../features/chat/PhotoEditor";
import { Bubble, Composer, DayDivider, senderColour } from "../../features/chat/ui";
import { isToday, isYesterday, money } from "../../lib/format";
import { emitAck, newClientId, useRoom, useSocketEvent } from "../../realtime/socket";
import { useAuth } from "../../state/auth";
import { colors, radius } from "../../theme";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { AuthImage } from "../../ui/AuthImage";
import { StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

type Row = { kind: "msg"; key: string; msg: ChatMessage } | { kind: "day"; key: string; label: string };

/** Screen 07 · Private chat between two merchants, usually about one market post. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const myName = useAuth((s) => s.merchant?.merchant.displayName) ?? "";

  const rtl = i18n.language === "ar";
  /** The thread's own menu: the actions that used to sit as a button on the offer strip. */
  const [menu, setMenu] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const chat = useQuery({ queryKey: ["chats", id], queryFn: () => chats.get(id) });
  const c = chat.data?.chat;
  const post = c && typeof c.post === "object" && c.post ? c.post : null;
  // The chat says which post it is about, not whose it is: ask the post.
  const postFull = useQuery({ queryKey: ["market", "post", post?.id], queryFn: () => market.get(post!.id), enabled: !!post?.id });
  const mine = postFull.data?.post.isMine;
  const open = (postFull.data?.post.status ?? post?.status) === "open";
  // The card follows the phone, not the post: what he follows is a model he gets price moves for,
  // which is the only thing this app lets anyone follow.
  const follows = useQuery({ queryKey: ["following"], queryFn: () => following.list() });
  const modelId = postFull.data?.post.phoneModelId ?? null;
  const isFollowed = !!modelId && (follows.data?.models ?? []).some((row) => row.phoneModel.id === modelId);
  const [followBusy, setFollowBusy] = useState(false);
  // Only the seller of an offer can be checked against the platform's own record. When the offer is
  // mine the other side is a buyer, and there is nothing public to verify them against, so the
  // header says "merchant" and no badge.
  const verified = !mine && postFull.data?.post.seller?.verified === true;
  /** Pieces on the offer, in the Arabic a merchant says out loud. */
  const pieces = (n: number) => (n === 1 ? t("chat.piecesOne") : n === 2 ? t("chat.piecesTwo") : t("chat.pieces", { count: n }));
  const toggleFollow = useCallback(async () => {
    if (!modelId || followBusy) return;
    setFollowBusy(true);
    setActionError(null);
    try {
      if (isFollowed) await following.unfollowModel(modelId);
      else await following.followModel(modelId);
      await qc.invalidateQueries({ queryKey: ["following"] });
    } catch {
      setActionError(t("chat.followFailed"));
    } finally {
      setFollowBusy(false);
    }
  }, [followBusy, isFollowed, modelId, qc, t]);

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

  /** A photo the user picked and has not sent yet, and why the last send failed. */
  const [attachment, setAttachment] = useState<PickedImage | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  /** The message being answered, from a swipe. Sent as replyTo. */
  // The other side's app has my messages, and then that they read them: the ticks move live.
  useSocketEvent<{ chatId: string; by: string; at: string }>("chat:delivered", (payload) => {
    if (payload?.chatId !== id || payload.by === me?.id) return;
    setMessages((cur) => cur.map((m) => (m.sender?.id === me?.id && !m.deliveredAt ? { ...m, deliveredAt: payload.at } : m)));
  });
  useSocketEvent<{ chatId: string; by: string; at: string }>("chat:read", (payload) => {
    if (payload?.chatId !== id || payload.by === me?.id) return;
    setMessages((cur) => cur.map((m) => (m.sender?.id === me?.id ? { ...m, deliveredAt: m.deliveredAt ?? payload.at, readAt: payload.at } : m)));
  });

  // A message deleted by either side, while the thread is open.
  useSocketEvent<{ chatId: string; messageId: string; forEveryone: boolean; by: string }>("chat:message:deleted", (payload) => {
    if (payload?.chatId !== id) return;
    setMessages((cur) =>
      cur.map((m) =>
        m.id === payload.messageId
          ? payload.forEveryone
            ? { ...m, body: "", attachments: [], deleted: true }
            : payload.by === me?.id
              ? m
              : m
          : m,
      ),
    );
  });
  const gallery = useMemo(
    () => messages.flatMap((m) => m.attachments.filter((a) => a.kind === "image" && a.url).map((a) => a.url as string)),
    [messages],
  );
  const [reply, setReply] = useState<{ id: string; name: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** Which picture of the conversation is open, by position: the viewer pages through them all. */
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  /** A photo on the editor's table, before it becomes the attachment. */
  const [editing, setEditing] = useState<PickedImage | null>(null);

  /** Ask for the permission the picker needs, and say so if it is refused instead of doing nothing. */
  async function pickImage(fromCamera: boolean) {
    setSendError(null);
    const perm = fromCamera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setSendError(t("chat.permission"));
      return;
    }
    // base64 rides along so the upload does not depend on the phone building a multipart body.
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7, base64: true };
    const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const picked = { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? null, width: a.width, height: a.height };
    // The photo goes to the editor first: crop it or write on it, or keep it as it is.
    setEditing(await preparePhoto(picked));
  }

  /**
   * The camera, straight from the thread: take the photo and it is on its way, no gallery step
   * and no second confirmation. The picture still goes through the editor first, so a shot that
   * needs cropping can be fixed before it leaves - cancelling there sends nothing.
   */
  async function capturePhoto() {
    setSendError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setSendError(t("chat.permission"));
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7, base64: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const picked = { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? null, width: a.width, height: a.height };
    setEditing(await preparePhoto(picked));
  }

  /** Several photos at once: uploaded together and sent as one album message. */
  async function pickAlbum() {
    setSendError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setSendError(t("chat.permission"));
      return;
    }
    // The server takes four images in one message; offering more would fail on send.
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, base64: true, allowsMultipleSelection: true, selectionLimit: 4, orderedSelection: true });
    if (res.canceled || !res.assets?.length) return;
    if (res.assets.length === 1) {
      const a = res.assets[0];
      setEditing(await preparePhoto({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? null, width: a.width, height: a.height }));
      return;
    }
    setBusy(true);
    try {
      const keys: string[] = [];
      for (const a of res.assets) {
        // Every photo is prepared the same way a single one is: resized to the long edge and
        // re-encoded. Sending the camera's original bytes is what made the server answer
        // "file too large" as soon as more than one was picked.
        const prepared = await preparePhoto({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? null, width: a.width, height: a.height });
        const up = await uploads.image(prepared);
        keys.push(up.attachment.key);
      }
      const ack = await emitAck<ChatMessage>("chat:message", { chatId: id, body: "", attachments: keys, clientId: newClientId(), replyTo: reply?.id });
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      if (ack.message) setMessages((cur) => (cur.some((m) => m.id === ack.message!.id) ? cur : [...cur, ack.message!]));
      setReply(null);
    } catch (e) {
      const tag = errorTag(e);
      setSendError(`${t("chat.imageFailed")} (${tag} · ${apiHost()})`);
    } finally {
      setBusy(false);
    }
  }

  async function send(body: string) {
    const img = attachment;
    setSendError(null);
    setBusy(true);
    const clientId = newClientId();
    // Show the photo in the thread straight away, from the phone's own file, so a slow upload
    // never looks like nothing happened.
    const local = img ? [{ key: `local-${clientId}`, url: img.uri, mimeType: img.type, size: 0, kind: "image" as const }] : [];
    const pending: ChatMessage = { id: clientId, clientId, chat: id, sender: { id: me?.id ?? null, name: myName, role: "merchant" }, body, attachments: local, createdAt: new Date().toISOString(), pending: true };
    setMessages((cur) => [...cur, pending]);
    let stage: "upload" | "send" = "upload";
    try {
      let keys: string[] | undefined;
      if (img) {
        const up = await uploads.image(img);
        keys = [up.attachment.key];
      }
      stage = "send";
      const ack = await emitAck<ChatMessage>("chat:message", { chatId: id, body, attachments: keys, clientId, replyTo: reply?.id });
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      setMessages((cur) => {
        const rest = cur.filter((m) => m.clientId !== clientId);
        return ack.message && !rest.some((m) => m.id === ack.message!.id) ? [...rest, ack.message] : rest;
      });
      setAttachment(null);
      setReply(null);
    } catch (e) {
      // Nothing was sent: take the optimistic bubble back, and say which call failed and with
      // what code, so a screenshot of this banner names the fault instead of "it failed".
      console.warn(`[chat] ${stage} failed`, e);
      setMessages((cur) => cur.filter((m) => m.clientId !== clientId));
      const tag = errorTag(e);
      const tooBig = e instanceof ApiError && (e.status === 413 || e.code === "FILE_TOO_LARGE");
      const why = tooBig ? t("chat.imageTooBig") : stage === "upload" ? t("chat.imageFailed") : t("chat.sendFailed");
      setSendError(`${why} (${tag} · ${apiHost()})`);
    } finally {
      setBusy(false);
    }
  }


  /** His own message, gone for both of them once he confirms. */
  function confirmDelete(message: ChatMessage) {
    const mine = message.sender?.id === me?.id;
    Alert.alert(t(mine ? "chat.deleteTitle" : "chat.hideTitle"), t(mine ? "chat.deleteBody" : "chat.hideBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("chat.delete"),
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await chats.deleteMessage(id, message.id, mine);
              setMessages((cur) => cur.map((m) => (m.id === message.id ? { ...m, body: "", attachments: [], deleted: true, deletedAt: new Date().toISOString() } : m)));
            } catch (e) {
              const code = e instanceof ApiError ? e.code : "NETWORK";
              setSendError(`${t("chat.deleteFailed")} (${code})`);
            }
          })();
        },
      },
    ]);
  }

  /** A recorded voice note: same path as a photo, with the audio upload endpoint. */
  async function sendVoice(file: { uri: string; name: string; type: string }) {
    setSendError(null);
    setBusy(true);
    const clientId = newClientId();
    const pending: ChatMessage = { id: clientId, clientId, chat: id, sender: { id: me?.id ?? null, name: myName, role: "merchant" }, body: "", attachments: [{ key: `local-${clientId}`, url: file.uri, mimeType: file.type, size: 0, kind: "audio" as const }], createdAt: new Date().toISOString(), pending: true };
    setMessages((cur) => [...cur, pending]);
    let stage: "upload" | "send" = "upload";
    try {
      // The recorder hands over a file, so its bytes are read here and sent as base64 - the same
      // transport the photo now uses, and the one this phone has always worked with.
      // A recording the app cannot read is its own failure: sending an empty body would come back as
      // a type refusal and hide the real reason.
      const bytes = await readBase64(file.uri);
      if (!bytes && Platform.OS !== "web") throw new ApiError(0, "RECORDING_EMPTY", "recording has no bytes");
      const up = await uploads.audio(bytes ? { ...file, base64: bytes } : file);
      stage = "send";
      const ack = await emitAck<ChatMessage>("chat:message", { chatId: id, body: "", attachments: [up.attachment.key], clientId });
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      setMessages((cur) => {
        const rest = cur.filter((m) => m.clientId !== clientId);
        return ack.message && !rest.some((m) => m.id === ack.message!.id) ? [...rest, ack.message] : rest;
      });
    } catch (e) {
      console.warn(`[chat] voice ${stage} failed`, e);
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

  const name = contactNameFor(c?.counterpart?.id) ?? c?.counterpart?.name ?? t("market.merchant");

  /** Run one of the thread's own actions, then let the list know. */
  const act = async (run: () => Promise<unknown>) => {
    setMenu(false);
    setActionError(null);
    try {
      await run();
      await qc.invalidateQueries({ queryKey: ["chats"] });
    } catch {
      setActionError(t("chats.actionFailed"));
    }
  };
  const confirmHide = () => {
    setMenu(false);
    Alert.alert(t("chats.deleteTitle"), t("chats.deleteBody", { name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("chats.delete"),
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await chats.hide(id);
              await qc.invalidateQueries({ queryKey: ["chats"] });
              if (router.canGoBack()) back();
              else replace("/messages");
            } catch {
              setActionError(t("chats.actionFailed"));
            }
          })();
        },
      },
    ]);
  };

  // Tapping a quote goes to the message it answers, and flashes it so the eye finds it.
  const listRef = useRef<FlatList<Row>>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const jumpToMessage = useCallback(
    (messageId: string) => {
      const index = rows.findIndex((r) => r.kind === "msg" && r.msg.id === messageId);
      if (index < 0) return;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      // Rows are not all the same height, so the first scroll is an estimate from the average row.
      // Each pass renders the target and measures it, and the next pass lands exactly on it.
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
    [rows],
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: v2.color.sunken }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ backgroundColor: v2.color.card, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: v2.color.border }}>
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, height: 60 }}>
          {(rtl
            ? [
                <Pressable key="menu" onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={t("chat.menu")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="more-horizontal" size={22} tint={v2.color.ink} />
                </Pressable>,
                <View key="who" style={{ flex: 1, minWidth: 0, alignItems: rtl ? "flex-end" : "flex-start" }}>
                  <Txt v="label" weight={600} numberOfLines={1} style={{ color: v2.color.ink, fontSize: 16 }}>{name}</Txt>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    {typing ? (
                      <Txt v="caption" style={{ color: v2.color.downInk, fontSize: 11.5, lineHeight: 16 }}>{t("chat.typing")}</Txt>
                    ) : verified ? (
                      <>
                        <Txt v="caption" style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 16 }}>{t("chat.verified")}</Txt>
                        <Icon name="verified" size={13} tint={v2.color.downInk} />
                      </>
                    ) : (
                      <Txt v="caption" style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 16 }}>{t("chat.merchantRole")}</Txt>
                    )}
                  </View>
                </View>,
                <View key="avatar" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.color.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="label" weight={700} style={{ color: v2.color.primary }}>{name.slice(0, 1)}</Txt>
                </View>,
                <Pressable key="back" onPress={() => (router.canGoBack() ? back() : replace("/messages"))} accessibilityRole="button" accessibilityLabel={t("common.back")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="back" size={22} tint={v2.color.ink} />
                </Pressable>,
              ]
            : [
                <Pressable key="back" onPress={() => (router.canGoBack() ? back() : replace("/messages"))} accessibilityRole="button" accessibilityLabel={t("common.back")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="back" size={22} tint={v2.color.ink} />
                </Pressable>,
                <View key="avatar" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.color.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Txt v="label" weight={700} style={{ color: v2.color.primary }}>{name.slice(0, 1)}</Txt>
                </View>,
                <View key="who" style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
                  <Txt v="label" weight={600} numberOfLines={1} style={{ color: v2.color.ink, fontSize: 16 }}>{name}</Txt>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    {typing ? (
                      <Txt v="caption" style={{ color: v2.color.downInk, fontSize: 11.5, lineHeight: 16 }}>{t("chat.typing")}</Txt>
                    ) : verified ? (
                      <>
                        <Icon name="verified" size={13} tint={v2.color.downInk} />
                        <Txt v="caption" style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 16 }}>{t("chat.verified")}</Txt>
                      </>
                    ) : (
                      <Txt v="caption" style={{ color: v2.color.muted, fontSize: 11.5, lineHeight: 16 }}>{t("chat.merchantRole")}</Txt>
                    )}
                  </View>
                </View>,
                <Pressable key="menu" onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={t("chat.menu")} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="more-horizontal" size={22} tint={v2.color.ink} />
                </Pressable>,
              ])}
        </View>
        {post ? (
          <View style={{ borderTopWidth: 1, borderTopColor: v2.color.border, paddingHorizontal: 12, paddingVertical: 10 }}>
            <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 10 }}>
              {(rtl
                ? [
                    <Pressable
                      key="follow"
                      onPress={() => { void toggleFollow(); }}
                      disabled={!modelId || followBusy}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isFollowed }}
                      accessibilityLabel={t(isFollowed ? "chat.following" : "chat.follow")}
                      style={{
                        // The flat chip in the frame was the one weak spot on the card: this one keeps
                        // the mint, adds an edge and an icon, so it reads as the action on the row
                        // without turning into a heavy solid button.
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        height: 30,
                        paddingHorizontal: 10,
                        borderRadius: v2.radius.pill,
                        backgroundColor: isFollowed ? v2.color.followEdge : v2.color.followSoft,
                        borderWidth: 1.5,
                        borderColor: v2.color.followEdge,
                      }}
                    >
                      <Icon name={isFollowed ? "check" : "plus"} size={14} tint={isFollowed ? v2.color.card : v2.color.followInk} />
                      <Txt v="caption" weight={600} style={{ color: isFollowed ? v2.color.card : v2.color.followInk, fontSize: 12.5, lineHeight: 16 }}>
                        {t(isFollowed ? "chat.following" : "chat.follow")}
                      </Txt>
                    </Pressable>,
                    <View key="price" style={{ height: 30, paddingHorizontal: 10, borderRadius: 10, backgroundColor: v2.color.priceChip, alignItems: "center", justifyContent: "center" }}>
                      <Txt v="label" weight={700} ltr style={{ color: v2.color.priceInk, fontSize: 14, lineHeight: 18 }}>{post.price ? money(post.price) : "-"}</Txt>
                    </View>,
                    <View key="info" style={{ flex: 1, minWidth: 0, overflow: "hidden", alignItems: "flex-end" }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" }}>
                        <Txt v="caption" weight={700} numberOfLines={1} style={{ flexShrink: 1, color: v2.color.ink, fontSize: 12.5, lineHeight: 18 }}>{t(mine ? "chat.cardMine" : "chat.cardTheirs")}</Txt>
                        <View style={{ paddingHorizontal: 6, height: 18, borderRadius: 6, backgroundColor: v2.color.accentSoft, alignItems: "center", justifyContent: "center" }}>
                          <Txt v="caption" weight={700} style={{ color: v2.color.priceInk, fontSize: 10, lineHeight: 14 }}>{t("common.currency")}</Txt>
                        </View>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" }}>
                        {rtl && postFull.data?.post.quantity ? (
                          <Txt v="caption" style={{ flexShrink: 0, color: v2.color.subtle, fontSize: 12, lineHeight: 17 }}>{pieces(postFull.data.post.quantity)}</Txt>
                        ) : null}
                        <Txt v="caption" numberOfLines={1} style={{ flexShrink: 1, color: v2.color.muted, fontSize: 12, lineHeight: 17 }}>
                          {post.brand} {post.model}{postFull.data?.post.storage ? ` · ${postFull.data.post.storage}` : ""}
                        </Txt>
                        {!rtl && postFull.data?.post.quantity ? (
                          <Txt v="caption" style={{ flexShrink: 0, color: v2.color.subtle, fontSize: 12, lineHeight: 17 }}>{pieces(postFull.data.post.quantity)}</Txt>
                        ) : null}
                      </View>
                    </View>,
                  ]
                : [
                    <View key="info" style={{ flex: 1, minWidth: 0, overflow: "hidden", alignItems: "flex-start" }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" }}>
                        <View style={{ paddingHorizontal: 6, height: 18, borderRadius: 6, backgroundColor: v2.color.accentSoft, alignItems: "center", justifyContent: "center" }}>
                          <Txt v="caption" weight={700} style={{ color: v2.color.priceInk, fontSize: 10, lineHeight: 14 }}>{t("common.currency")}</Txt>
                        </View>
                        <Txt v="caption" weight={700} numberOfLines={1} style={{ flexShrink: 1, color: v2.color.ink, fontSize: 12.5, lineHeight: 18 }}>{t(mine ? "chat.cardMine" : "chat.cardTheirs")}</Txt>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" }}>
                        <Txt v="caption" numberOfLines={1} style={{ flexShrink: 1, color: v2.color.muted, fontSize: 12, lineHeight: 17 }}>
                          {post.brand} {post.model}{postFull.data?.post.storage ? ` · ${postFull.data.post.storage}` : ""}
                        </Txt>
                        {postFull.data?.post.quantity ? (
                          <Txt v="caption" style={{ flexShrink: 0, color: v2.color.subtle, fontSize: 12, lineHeight: 17 }}>{pieces(postFull.data.post.quantity)}</Txt>
                        ) : null}
                      </View>
                    </View>,
                    <View key="price" style={{ height: 30, paddingHorizontal: 10, borderRadius: 10, backgroundColor: v2.color.priceChip, alignItems: "center", justifyContent: "center" }}>
                      <Txt v="label" weight={700} ltr style={{ color: v2.color.priceInk, fontSize: 14, lineHeight: 18 }}>{post.price ? money(post.price) : "-"}</Txt>
                    </View>,
                    <Pressable
                      key="follow"
                      onPress={() => { void toggleFollow(); }}
                      disabled={!modelId || followBusy}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isFollowed }}
                      accessibilityLabel={t(isFollowed ? "chat.following" : "chat.follow")}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        height: 30,
                        paddingHorizontal: 10,
                        borderRadius: v2.radius.pill,
                        backgroundColor: isFollowed ? v2.color.followEdge : v2.color.followSoft,
                        borderWidth: 1.5,
                        borderColor: v2.color.followEdge,
                      }}
                    >
                      <Txt v="caption" weight={600} style={{ color: isFollowed ? v2.color.card : v2.color.followInk, fontSize: 12.5, lineHeight: 16 }}>
                        {t(isFollowed ? "chat.following" : "chat.follow")}
                      </Txt>
                      <Icon name={isFollowed ? "check" : "plus"} size={14} tint={isFollowed ? v2.color.card : v2.color.followInk} />
                    </Pressable>,
                  ])}
            </View>
          </View>
        ) : null}
      </View>
      {actionError ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 12, marginTop: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: v2.radius.input, backgroundColor: v2.color.dangerSoft }}>
          <Icon name="info" size={16} tint={v2.color.danger} />
          <Txt v="caption" style={{ flex: 1, color: v2.color.danger }}>{actionError}</Txt>
        </View>
      ) : null}
      {chat.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => chat.refetch()} /> : null}
      <FlatList
        ref={listRef}
        inverted
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{ paddingVertical: 8 }}
        onEndReached={() => hasMore && messages[0] && load(messages[0].id)}
        onScrollToIndexFailed={(info) => {
          // The row is taller than the estimate: land near it, then correct once it is measured.
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
          setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 }), 140);
        }}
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
          ) : item.msg.deleted ? (
            // A marker, not a hole: the conversation still reads in order, and both sides see it.
            <View style={{ alignItems: "center", paddingVertical: 6 }}>
              <Txt v="caption" color="ink-subtle">{t("chat.deleted")}</Txt>
            </View>
          ) : (
            <Bubble
              mine={item.msg.sender?.id === me?.id}
              body={item.msg.body}
              attachments={item.msg.attachments}
              at={item.msg.createdAt}
              pending={item.msg.pending}
              deliveredAt={item.msg.deliveredAt}
              readAt={item.msg.readAt}
              onPressImage={(url) => setViewerAt(Math.max(0, gallery.indexOf(url)))}
              onLongPress={() => confirmDelete(item.msg)}
              replyTo={item.msg.replyTo}
              onPressReply={jumpToMessage}
              highlight={highlightId === item.msg.id}
              onSwipeReply={() =>
                setReply({
                  id: item.msg.id,
                  name: item.msg.sender?.name ?? "",
                  text:
                    item.msg.body ||
                    (item.msg.attachments.some((a) => a.kind === "audio") ? t("chats.voice") : t("chats.photo")),
                })
              }
            />
          )
        }
      />
      <Composer
        placeholder={t("chat.ph")}
        onSend={send}
        onAttach={() => { void pickAlbum(); }}
        onCamera={() => { void capturePhoto(); }}
        onEditAttachment={attachment ? () => setEditing(attachment) : undefined}
        onTyping={() => emitAck("chat:typing", { chatId: id }, 1000)}
        attachment={attachment}
        onClearAttachment={() => setAttachment(null)}
        reply={reply ? { name: reply.name, text: reply.text } : null}
        onCancelReply={() => setReply(null)}
        error={sendError}
        busy={busy}
        onVoice={(file) => { void sendVoice(file); }}
        onError={setSendError}
      />
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(15,27,45,0.32)" }} onPress={() => setMenu(false)}>
          <View
            style={{
              position: "absolute",
              top: insets.top + 54,
              [rtl ? "left" : "right"]: 8,
              width: 232,
              backgroundColor: v2.color.card,
              borderRadius: v2.radius.card,
              paddingVertical: 6,
              borderWidth: 1,
              borderColor: v2.color.border,
            }}
          >
            {mine && open ? (
              <MenuItem
                icon="tag"
                label={t("chat.closeOffer")}
                onPress={() => {
                  setMenu(false);
                  push({ pathname: "/close/[id]", params: { id: post!.id, chatWith: c?.counterpart?.id ?? "", name } });
                }}
              />
            ) : null}
            <MenuItem icon="pin" label={t(c?.pinned ? "chats.unpin" : "chats.pin")} onPress={() => { void act(() => chats.pin(id, !c?.pinned)); }} />
            <MenuItem icon={c?.muted ? "bell" : "bell-off"} label={t(c?.muted ? "chats.unmute" : "chats.mute")} onPress={() => { void act(() => chats.mute(id, !c?.muted)); }} />
            <MenuItem icon="x" label={t("chats.delete")} danger onPress={confirmHide} />
          </View>
        </Pressable>
      </Modal>
      <ImageViewer urls={gallery} at={viewerAt} onChange={setViewerAt} onClose={() => setViewerAt(null)} />
      <PhotoEditor
        photo={editing}
        onCancel={() => { setAttachment(editing); setEditing(null); }}
        onDone={(photo) => { setAttachment(photo); setEditing(null); }}
      />
    </KeyboardAvoidingView>
  );
}

/** One row of the thread's menu: an icon, a word, and nothing else. */
function MenuItem({ icon, label, onPress, danger }: { icon: "tag" | "pin" | "bell" | "bell-off" | "x"; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, height: 44, backgroundColor: pressed ? v2.color.sunken : "transparent" })}
    >
      <Icon name={icon} size={18} tint={danger ? v2.color.danger : v2.color.ink} />
      <Txt v="label" style={{ color: danger ? v2.color.danger : v2.color.ink }}>{label}</Txt>
    </Pressable>
  );
}

/** Full-screen photo: tap anywhere to close. */
/**
 * The pictures of this conversation, one page each: swipe left and right to move between them,
 * the way a gallery does. The counter on top says where he is; tapping the picture closes it.
 */
function ImageViewer({
  urls, at, onChange, onClose,
}: {
  urls: string[];
  at: number | null;
  onChange: (index: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList<string>>(null);
  const open = at !== null && urls.length > 0;

  useEffect(() => {
    if (!open) return;
    // Opening on the picture he tapped, not on the first one.
    const id = setTimeout(() => list.current?.scrollToIndex({ index: Math.min(at ?? 0, urls.length - 1), animated: false }), 0);
    return () => clearTimeout(id);
  }, [open, at, urls.length]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.94)" }}>
        <FlatList
          ref={list}
          data={urls}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(url, index) => `${index}-${url}`}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onMomentumScrollEnd={(event) => onChange(Math.round(event.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <Pressable onPress={onClose} accessibilityLabel="close image" style={{ width, alignItems: "center", justifyContent: "center" }}>
              <AuthImage url={item} width={width} maxHeight={Math.round(height * 0.8)} radius={0} />
            </Pressable>
          )}
        />
        {urls.length > 1 ? (
          <View pointerEvents="none" style={{ position: "absolute", top: 52, alignSelf: "center", paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <Txt v="caption" color="on-primary" ltr>{Math.min((at ?? 0) + 1, urls.length)} / {urls.length}</Txt>
          </View>
        ) : null}
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("common.close")} style={{ position: "absolute", top: 44, end: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
          <Icon name="x" size={20} color="on-primary" />
        </Pressable>
      </View>
    </Modal>
  );
}
