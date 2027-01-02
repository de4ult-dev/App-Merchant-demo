import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { push, replace, back } from "../../lib/nav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, Modal, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { chats, market, PickedImage } from "../../api/endpoints";
import { preparePhoto } from "../../lib/media";
import { contactNameFor } from "../../features/contacts/store";
import type { ChatMessage, ChatsList, ClosePost } from "../../api/types";
import { afterClose } from "../../features/chat/afterClose";
import { Avatar } from "../../features/chat/Avatar";
import { Bubble, DayDivider } from "../../features/chat/Bubble";
import { ChatHeader, HeaderButton } from "../../features/chat/ChatHeader";
import { Confirm, ConfirmDialog } from "../../features/chat/ConfirmDialog";
import { ImageViewer } from "../../features/chat/ImageViewer";
import { MenuAction, MessageMenu } from "../../features/chat/MessageMenu";
import { OfferBar } from "../../features/chat/OfferBar";
import { PhotoEditor } from "../../features/chat/PhotoEditor";
import { splitQuote } from "../../features/chat/quote";
import { ScrollToEnd, useAwayFromEnd } from "../../features/chat/ScrollToEnd";
import { sendErrorText } from "../../features/chat/sendError";
import { rowKey } from "../../features/chat/thread";
import { useJump } from "../../features/chat/useJump";
import { chatSource, Draft, useThread } from "../../features/chat/useThread";
import { ThreadPage } from "../../features/chat/ThreadPage";
import { Composer } from "../../features/chat/ui";
import { useLatest } from "../../lib/useLatest";
import { dateDMY, isToday, isYesterday } from "../../lib/format";
import { emitAck, useOnline, useRoom, useSocketEvent } from "../../realtime/socket";
import { useAuth } from "../../state/auth";
import { dark } from "../../theme/dark";
import { shadow } from "../../theme";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { StateView } from "../../ui/kit";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { Press } from "../../ui/Press";

const KEEP_PLACE = { minIndexForVisible: 0 };

type Row = { kind: "msg"; key: string; msg: ChatMessage; first: boolean } | { kind: "day"; key: string; label: string };

/** Private chat between two merchants, usually about one market post. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);

  const rtl = i18n.language === "ar";
  /** The thread's own menu: the actions that used to sit as a button on the offer strip. */
  const [menu, setMenu] = useState(false);
  const [menuFor, setMenuFor] = useState<ChatMessage | null>(null);
  const [ask, setAsk] = useState<Confirm | null>(null);
  const { away, onScroll } = useAwayFromEnd();
  const [actionError, setActionError] = useState<string | null>(null);

  const chat = useQuery({ queryKey: ["chats", id], queryFn: () => chats.get(id), refetchInterval: 30_000 });
  // The list already knows who this is, so the header is never blank.
  const c = chat.data?.chat ?? qc.getQueryData<ChatsList>(["chats"])?.chats.find((one) => one.id === id);
  const post = c && typeof c.post === "object" && c.post ? c.post : null;
  // The chat says which post it is about, not whose it is: ask the post.
  const postFull = useQuery({ queryKey: ["market", "post", post?.id], queryFn: () => market.get(post!.id), enabled: !!post?.id });
  const mine = postFull.data?.post.isMine;
  const open = (postFull.data?.post.status ?? post?.status) === "open";
  // The seller can mark the offer sold to this chat's merchant from the card. Buyers only see
  // the sold state after the offer closes.
  const sold = (postFull.data?.post.status ?? post?.status) === "closed";
  // On a request he is the buyer, so the same control closes the request instead of selling it.
  const request = (postFull.data?.post.type ?? null) === "wanted";
  const [closing, setClosing] = useState(false);
  const markSold = async () => {
    if (!post || sold || closing) return;
    setClosing(true);
    setActionError(null);
    try {
      const body: ClosePost = { result: "sold", units: postFull.data?.post.quantity ?? 1 };
      if (c?.counterpart?.id) {
        body.buyerKind = "merchant";
        body.buyerMerchantId = c.counterpart.id;
      } else {
        body.buyerKind = "outside";
      }
      await market.close(post.id, body);
      await Promise.all([qc.invalidateQueries({ queryKey: ["market"] }), qc.invalidateQueries({ queryKey: ["chats"] }), postFull.refetch()]);
    } catch (e) {
      setActionError(e instanceof ApiError && e.status === 0 ? t("common.network") : (e as Error).message);
    } finally {
      setClosing(false);
    }
  };
  const closeRequest = async () => {
    if (!post || sold || closing) return;
    setClosing(true);
    setActionError(null);
    try {
      // Nothing was sold: he no longer needs the phone, so the close records no sale and no buyer.
      await market.close(post.id, { result: "not_sold" });
      await Promise.all([qc.invalidateQueries({ queryKey: ["market"] }), qc.invalidateQueries({ queryKey: ["chats"] }), postFull.refetch()]);
    } catch (e) {
      setActionError(e instanceof ApiError && e.status === 0 ? t("common.network") : (e as Error).message);
    } finally {
      setClosing(false);
    }
  };
  // Only the seller of an offer can be checked against the platform's own record. When the offer is
  // mine the other side is a buyer, and there is nothing public to verify them against, so the
  // header says "merchant" and no badge.
  const verified = !mine && postFull.data?.post.seller?.verified === true;

  const [typing, setTyping] = useState(false);

  const markRead = useCallback(() => {
    chats.read(id).then(() => qc.invalidateQueries({ queryKey: ["chats"] })).catch(() => undefined);
  }, [id, qc]);

  const source = useMemo(() => chatSource(id), [id]);
  const thread = useThread<ChatMessage>(source, markRead);
  const { messages, hasMore, loading, loadOlder, update } = thread;
  useEffect(markRead, [markRead]);
  useRoom("chat:join", "chat:leave", { chatId: id });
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
    update((cur) => cur.map((m) => (m.sender?.id === me?.id && !m.deliveredAt ? { ...m, deliveredAt: payload.at } : m)));
  });
  useSocketEvent<{ chatId: string; by: string; at: string }>("chat:read", (payload) => {
    if (payload?.chatId !== id || payload.by === me?.id) return;
    update((cur) => cur.map((m) => (m.sender?.id === me?.id ? { ...m, deliveredAt: m.deliveredAt ?? payload.at, readAt: payload.at } : m)));
  });

  // A message deleted by either side, while the thread is open.
  useSocketEvent<{ chatId: string; messageId: string; forEveryone: boolean; by: string }>("chat:message:deleted", (payload) => {
    if (payload?.chatId !== id) return;
    update((cur) =>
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
  /** Which picture of the conversation is open, by position: the viewer pages through them all. */
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  /** A photo on the editor's table, before it becomes the attachment. */
  const [editing, setEditing] = useState<PickedImage | null>(null);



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
    const photos = res.assets.map((a) => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", base64: a.base64 ?? null, width: a.width, height: a.height }));
    if (photos.length === 1) return setEditing(await preparePhoto(photos[0]));
    submit({ images: photos, reply });
    setReply(null);
  }

  function send(body: string) {
    submit({ body, images: attachment ? [attachment] : undefined, reply });
    setAttachment(null);
    setReply(null);
  }

  /** Shows the message, goes down to it, and says why if it did not go. */
  function submit(draft: Draft) {
    setSendError(null);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    thread.send(draft).then(() => qc.invalidateQueries({ queryKey: ["chats"], exact: true }), (e) => setSendError(sendErrorText(e, t)));
  }

  function retry(message: ChatMessage) {
    setSendError(null);
    thread.retry(message).catch((e) => setSendError(sendErrorText(e, t)));
  }

  /** Own message, deleted for both sides after confirmation. */
  function confirmDelete(message: ChatMessage) {
    const mine = message.sender?.id === me?.id;
    setAsk({
      title: t(mine ? "chat.deleteTitle" : "chat.hideTitle"),
      body: t(mine ? "chat.deleteBody" : "chat.hideBody"),
      action: t("chat.delete"),
      run: () => { void removeMessage(message, mine); },
    });
  }

  async function removeMessage(message: ChatMessage, mine: boolean) {
    try {
      await chats.deleteMessage(id, message.id, mine);
      update((cur) => cur.map((m) => (m.id === message.id ? { ...m, body: "", attachments: [], deleted: true, deletedAt: new Date().toISOString() } : m)));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "NETWORK";
      setSendError(`${t("chat.deleteFailed")} (${code})`);
    }
  }

  const rows = useMemo(() => {
    const out: Row[] = [];
    let last = "";
    let sender: string | null | undefined;
    for (const m of messages) {
      const day = new Date(m.createdAt).toDateString();
      if (day !== last) {
        last = day;
        sender = undefined;
        out.push({ kind: "day", key: `d-${day}`, label: isToday(m.createdAt) ? t("common.today") : isYesterday(m.createdAt) ? t("common.yesterday") : dateDMY(m.createdAt) });
      }
      const from = m.sender?.id ?? null;
      out.push({ kind: "msg", key: rowKey(m), msg: m, first: from !== sender });
      sender = from;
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
    const run = async () => {
      try {
        await chats.hide(id);
        await qc.invalidateQueries({ queryKey: ["chats"] });
        if (router.canGoBack()) back();
        else replace("/messages");
      } catch {
        setActionError(t("chats.actionFailed"));
      }
    };
    afterClose(() => setAsk({ title: t("chats.deleteTitle"), body: t("chats.deleteBody", { name }), action: t("chats.delete"), run: () => { void run(); } }));
  };

  /** The message in one line, for the quote and for the menu. */
  const snippet = (m: ChatMessage) => splitQuote(m.body).text || t(m.attachments.some((a) => a.kind === "audio") ? "chats.voice" : "chats.photo");
  const answer = (m: ChatMessage) => setReply({ id: m.id, name: m.sender?.name ?? "", text: snippet(m) });
  const messageActions = (m: ChatMessage): MenuAction[] => {
    const words = splitQuote(m.body).text;
    if (m.failed) {
      return [
        { icon: "refresh", label: t("chat.retry"), run: () => retry(m) },
        { icon: "trash", label: t("menu.delete"), danger: true, run: () => thread.remove(m.id) },
      ];
    }
    return [
      { icon: "reply", label: t("menu.reply"), run: () => answer(m) },
      ...(words ? [{ icon: "copy" as const, label: t("menu.copy"), run: () => { void Clipboard.setStringAsync(words); } }] : []),
      { icon: "trash", label: t(m.sender?.id === me?.id ? "menu.delete" : "menu.hide"), danger: true, run: () => confirmDelete(m) },
    ];
  };

  const listRef = useRef<FlatList<Row>>(null);
  // The list is inverted, so the newest message is offset 0: when the keyboard opens the timeline
  // goes back down to it instead of sitting behind the composer.
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => show.remove();
  }, []);
  const rowsRef = useLatest(rows);
  const { flashId, jump, onScrollToIndexFailed } = useJump(listRef, (messageId) => rowsRef.current.findIndex((r) => r.kind === "msg" && r.msg.id === messageId));
  const galleryRef = useLatest(gallery);
  const openPhoto = useCallback((url: string) => setViewerAt(Math.max(0, galleryRef.current.indexOf(url))), [galleryRef]);
  const connected = useOnline();

  return (
    <ThreadPage>
      <ChatHeader
        avatar={<Avatar id={c?.counterpart?.id} name={name} />}
        title={name}
        subtitle={!connected ? t("chat.connecting") : typing ? t("chat.typing") : c?.counterpartOnline ? t("chat.online") : t(verified ? "chat.verified" : "chat.merchantRole")}
        live={typing}
        verified={verified}
        actions={<HeaderButton icon="more" label={t("chat.menu")} onPress={() => setMenu(true)} />}
      >
        {post ? (
          <OfferBar
            name={`${post.brand} ${post.model}`}
            storage={postFull.data?.post.storage}
            quantity={postFull.data?.post.quantity}
            price={post.price}
            mine={mine}
            sold={sold}
            canClose={!!mine && open}
            busy={closing}
            request={request}
            onClose={() => void (request ? closeRequest() : markSold())}
          />
        ) : null}
      </ChatHeader>
      {actionError ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 12, marginTop: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: v2.radius.input, backgroundColor: dark.dangerSoft }}>
          <Icon name="info" size={16} tint={dark.danger} />
          <Txt v="caption" style={{ flex: 1, color: dark.danger }}>{actionError}</Txt>
        </View>
      ) : null}
      {chat.isError && !c ? <StateView kind="error" body={t("common.network")} onRetry={() => chat.refetch()} /> : null}
      <FlatList
        ref={listRef}
        inverted
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{ paddingVertical: 8 }}
        onScroll={onScroll}
        scrollEventThrottle={100}
        onEndReached={() => { void loadOlder(); }}
        initialNumToRender={14}
        windowSize={11}
        // Reading older messages: new ones must not push them away.
        maintainVisibleContentPosition={away ? KEEP_PLACE : undefined}
        onScrollToIndexFailed={onScrollToIndexFailed}
        ListFooterComponent={
          loading || thread.loadingOlder ? <ActivityIndicator color={dark.muted} style={{ paddingVertical: 12 }} /> : !hasMore ? (
            <Line gap={6} style={{ alignSelf: "center", backgroundColor: dark.notice, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, margin: 12, ...shadow.card }}>
              <Icon name="lock" size={13} tint={dark.muted} />
              <Txt v="caption" style={{ color: dark.muted, fontSize: 12.5, lineHeight: 18 }}>{t("chat.hidden")}</Txt>
            </Line>
          ) : undefined
        }
        renderItem={({ item }) =>
          item.kind === "day" ? (
            <DayDivider label={item.label} />
          ) : (
            <Bubble
              mine={item.msg.sender?.id === me?.id}
              first={item.first}
              deleted={item.msg.deleted}
              body={item.msg.body}
              attachments={item.msg.attachments}
              at={item.msg.createdAt}
              pending={item.msg.pending}
              failed={item.msg.failed}
              onRetry={item.msg.failed ? () => retry(item.msg) : undefined}
              deliveredAt={item.msg.deliveredAt}
              readAt={item.msg.readAt}
              onPressImage={openPhoto}
              onLongPress={item.msg.pending ? undefined : () => setMenuFor(item.msg)}
              replyTo={item.msg.replyTo}
              onPressReply={jump}
              highlight={flashId === item.msg.id}
              onSwipeReply={item.msg.pending || item.msg.failed ? undefined : () => answer(item.msg)}
            />
          )
        }
      />
      <ScrollToEnd visible={away} onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })} />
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
        onVoice={(file) => submit({ audio: file })}
        onError={setSendError}
      />
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Press style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.62)" }} onPress={() => setMenu(false)}>
          <View
            style={{
              position: "absolute",
              top: insets.top + 54,
              [rtl ? "left" : "right"]: 8,
              width: 232,
              backgroundColor: dark.card,
              borderRadius: v2.radius.card,
              paddingVertical: 6,
              borderWidth: 1,
              borderColor: dark.border,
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
            <MenuItem icon="trash" label={t("chats.delete")} danger onPress={confirmHide} />
          </View>
        </Press>
      </Modal>
      <MessageMenu
        open={!!menuFor}
        name={menuFor?.sender?.name ?? ""}
        text={menuFor ? snippet(menuFor) : ""}
        actions={menuFor ? messageActions(menuFor) : []}
        onClose={() => setMenuFor(null)}
      />
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
      <ImageViewer urls={gallery} at={viewerAt} onChange={setViewerAt} onClose={() => setViewerAt(null)} />
      <PhotoEditor
        photo={editing}
        onCancel={() => { setAttachment(editing); setEditing(null); }}
        onDone={(photo) => { setAttachment(photo); setEditing(null); }}
      />
    </ThreadPage>
  );
}

/** One row of the thread's menu: an icon, a word, and nothing else. */
function MenuItem({ icon, label, onPress, danger }: { icon: "tag" | "pin" | "bell" | "bell-off" | "trash"; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ backgroundColor: pressed ? dark.sunken : "transparent" })}
    >
      <Line gap={12} style={{ height: 48, paddingHorizontal: 16 }}>
        <Icon name={icon} size={19} tint={danger ? dark.danger : dark.muted} />
        <Txt v="label" style={{ flex: 1, color: danger ? dark.danger : dark.ink }}>{label}</Txt>
      </Line>
    </Press>
  );
}
