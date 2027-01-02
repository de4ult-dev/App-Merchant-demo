import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useTranslation } from "react-i18next";

import { chats } from "../../api/endpoints";
import type { Chat } from "../../api/types";
import { HeaderButton } from "../../features/chat/ChatHeader";
import { Confirm, ConfirmDialog } from "../../features/chat/ConfirmDialog";
import { MenuAction, MessageMenu } from "../../features/chat/MessageMenu";
import { chatSource, prefetchThread, roomSource } from "../../features/chat/useThread";
import { ChatRow, UnreadBadge } from "../../features/chats/ChatRow";
import { OfferStatuses } from "../../features/chats/OfferStatuses";
import { RoomRow } from "../../features/chats/RoomRow";
import { previewText } from "../../features/chats/previewText";
import { useChats, useRoomInfo } from "../../features/chats/unread";
import { ComingSoon } from "../../features/ComingSoon";
import { roomPosts } from "../../features/market/board";
import { contactNameFor, loadContactMap } from "../../features/contacts/store";
import { push } from "../../lib/nav";
import { usePull } from "../../lib/usePull";
import { useAuth } from "../../state/auth";
import { dark } from "../../theme/dark";
import { Icon } from "../../ui/Icon";
import { Button, StateView } from "../../ui/kit";
import { Chip, Line, Row, ScreenHeader } from "../../ui/layout";
import { SearchField } from "../../ui/SearchField";
import { Sheet } from "../../ui/Sheet";
import { Txt } from "../../ui/Txt";

/** How many private chats are loaded before they are opened. */
const PRELOAD = 6;

type ListRow = { kind: "room" } | { kind: "filter" } | { kind: "chat"; chat: Chat };

/** WhatsApp's first screen: the offers as statuses, the merchants' room, then the private chats. */
export default function MessagesTab() {
  const { t } = useTranslation();
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  if (!approved) return <ComingSoon title={t("tabs.messages")} icon="chat" needsApproval />;
  return <ChatList />;
}

function ChatList() {
  const { t } = useTranslation();
  const myId = useAuth((s) => s.user?.id);
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [menuFor, setMenuFor] = useState<Chat | null>(null);
  const [ask, setAsk] = useState<Confirm | null>(null);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(false);
  const fromMenu = (run: () => void) => { setMenu(false); run(); };
  // The saved names arrive after the first paint; drawing again puts them on the chats.
  const [, setNamed] = useState(false);
  useEffect(() => { void loadContactMap().then(() => setNamed(true)); }, []);

  const q = useChats();
  const room = useRoomInfo();
  const group = room.data?.group;
  // Keyed on `refetch`: the query objects are new every render and would loop the effect.
  const { refetch: refetchChats } = q;
  const { refetch: refetchRoom } = room;
  useFocusEffect(useCallback(() => { refetchChats(); refetchRoom(); }, [refetchChats, refetchRoom]));

  const pull = usePull(useCallback(() => Promise.all([refetchChats(), refetchRoom()]), [refetchChats, refetchRoom]));
  // The room and the newest chats are loaded ahead, so a tap opens them full.
  const qc = useQueryClient();
  const newest = (q.data?.chats ?? []).slice(0, PRELOAD).map((c) => c.id).join(",");
  useEffect(() => {
    prefetchThread(qc, roomSource);
    void qc.prefetchQuery(roomPosts);
  }, [qc]);
  useEffect(() => {
    for (const id of newest ? newest.split(",") : []) prefetchThread(qc, chatSource(id));
  }, [qc, newest]);

  const nameOf = (chat: Chat) => contactNameFor(chat.counterpart?.id) ?? chat.counterpart?.name ?? t("market.merchant");
  const wanted = search.trim().toLowerCase();
  const filtering = unreadOnly || !!wanted;
  // An empty thread (a create that never got its first message) is not a conversation.
  const list = (q.data?.chats ?? []).filter((c) => c.lastMessage && (!unreadOnly || c.unreadCount > 0) && (!wanted || nameOf(c).toLowerCase().includes(wanted)));
  const rows: ListRow[] = [
    { kind: "room" },
    ...(unreadOnly ? [{ kind: "filter" } as const] : []),
    ...list.map((chat) => ({ kind: "chat", chat }) as const),
  ];

  const act = async (run: () => Promise<unknown>) => {
    setFailed(false);
    try {
      await run();
      await refetchChats();
    } catch {
      setFailed(true);
    }
  };
  const actionsFor = (chat: Chat): MenuAction[] => [
    { icon: "pin", label: t(chat.pinned ? "chats.unpin" : "chats.pin"), run: () => { void act(() => chats.pin(chat.id, !chat.pinned)); } },
    { icon: chat.muted ? "bell" : "bell-off", label: t(chat.muted ? "chats.unmute" : "chats.mute"), run: () => { void act(() => chats.mute(chat.id, !chat.muted)); } },
    {
      icon: "trash",
      label: t("chats.delete"),
      danger: true,
      // Hides the chat for this merchant only.
      run: () => setAsk({
        title: t("chats.deleteTitle"),
        body: t("chats.deleteBody", { name: nameOf(chat) }),
        action: t("chats.delete"),
        run: () => { void act(() => chats.hide(chat.id)); },
      }),
    },
  ];

  const empty = q.isLoading ? <StateView kind="loading" />
    : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} />
    : !filtering ? <NoChats />
    : <Txt v="body-sm" align="center" style={{ color: dark.muted, paddingVertical: 40 }}>{t(wanted ? "chats.searchNone" : "chats.unreadNone")}</Txt>;

  return (
    <View style={{ flex: 1, backgroundColor: dark.page }}>
      <ScreenHeader
        title={t("chats.header")}
        end={(
          <Line gap={0} style={{ marginEnd: -10 }}>
            <HeaderButton icon="plus" label={t("contacts.newTitle")} onPress={() => push("/contacts")} />
            <HeaderButton icon="more" label={t("chats.menu")} onPress={() => setMenu(true)} />
          </Line>
        )}
      />
      <FlatList
        data={rows}
        keyExtractor={(row) => (row.kind === "chat" ? row.chat.id : row.kind)}
        // The room (the first row, right after the header) stays in view; the chats go under it.
        stickyHeaderIndices={[1]}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl tintColor={dark.action} colors={[dark.action]} progressBackgroundColor={dark.sunken} {...pull} />}
        ListHeaderComponent={(
          <View style={{ paddingBottom: 6 }}>
            <SearchField value={search} onChange={setSearch} placeholder={t("chats.searchPh")} />
            {wanted ? null : <OfferStatuses readAt={group?.readAt} />}
            {failed ? <Txt v="caption" accessibilityRole="alert" style={{ color: dark.danger, paddingHorizontal: 16, paddingVertical: 6 }}>{t("chats.actionFailed")}</Txt> : null}
          </View>
        )}
        ListFooterComponent={list.length ? undefined : empty}
        renderItem={({ item }) => {
          if (item.kind === "room") return <RoomRow last={room.data ? group?.lastMessage : undefined} unread={group?.unreadCount ?? 0} myId={myId} onPress={() => push("/room")} />;
          if (item.kind === "filter") {
            return <Line style={{ paddingHorizontal: 16, paddingBottom: 6 }}><Chip label={`${t("chats.unread")}  ×`} on onPress={() => setUnreadOnly(false)} /></Line>;
          }
          const { chat } = item;
          return <ChatRow chat={chat} name={nameOf(chat)} onPress={() => push({ pathname: "/chat/[id]", params: { id: chat.id } })} onLongPress={() => setMenuFor(chat)} />;
        }}
      />
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <Row first icon="chat" title={t("contacts.newTitle")} onPress={() => fromMenu(() => push("/contacts"))} />
        <Row icon="eye" title={t(unreadOnly ? "chats.all" : "chats.unread")} end={q.data?.unreadTotal ? <UnreadBadge count={q.data.unreadTotal} /> : null} onPress={() => fromMenu(() => setUnreadOnly(!unreadOnly))} />
        <Row icon="package" title={t("account.myOffersShort")} onPress={() => fromMenu(() => push("/my-offers"))} />
        <Row icon="bell" title={t("notifications.title")} onPress={() => fromMenu(() => push("/notifications"))} />
      </Sheet>
      <MessageMenu
        open={!!menuFor}
        name={menuFor ? nameOf(menuFor) : ""}
        text={previewText(menuFor?.lastMessage?.preview, t)}
        actions={menuFor ? actionsFor(menuFor) : []}
        onClose={() => setMenuFor(null)}
      />
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </View>
  );
}

/** Nothing to show yet: say what this screen is for, and open the door to the market. */
function NoChats() {
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: "center", paddingHorizontal: 32, paddingTop: 32, gap: 10 }}>
      <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: dark.actionSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon name="chat" size={34} tint={dark.action} />
      </View>
      <Txt v="title" align="center" style={{ color: dark.ink }}>{t("chats.emptyTitle")}</Txt>
      <Txt v="body-sm" style={{ color: dark.muted }} align="center">{t("chats.emptyBody")}</Txt>
      <View style={{ marginTop: 10, minWidth: 220 }}>
        <Button kind="primary" icon="bag" label={t("chats.emptyCta")} onPress={() => push("/room")} full />
      </View>
    </View>
  );
}
