import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import type { GroupInfo, GroupMessage } from "../../api/types";
import { useReconnected, useRoom, useSocketEvent } from "../../realtime/socket";
import { useAuth } from "../../state/auth";
import { receive, roomSource } from "../chat/useThread";
import { ROOM_KEY } from "./unread";

const NO_PAYLOAD = {};

/** Keeps the chats tab, the room and the offers live on whichever screen is open. Renders nothing. */
export function LiveUpdates() {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user?.id);
  useRoom("group:join", null, NO_PAYLOAD);

  useSocketEvent<{ message: GroupMessage }>("group:message", ({ message }) => {
    receive(qc, roomSource, message);
    const mine = message.sender?.id === me;
    qc.setQueryData<GroupInfo>(ROOM_KEY, (cur) => (cur ? { group: { ...cur.group, lastMessage: message, lastMessageAt: message.createdAt, unreadCount: (cur.group.unreadCount ?? 0) + (mine ? 0 : 1) } } : cur));
  });
  useSocketEvent("market:changed", () => { void qc.invalidateQueries({ queryKey: ["market"] }); });
  // Whatever was missed or failed during the break is asked for again.
  useReconnected(useCallback(() => { void qc.invalidateQueries(); }, [qc]));
  return null;
}
