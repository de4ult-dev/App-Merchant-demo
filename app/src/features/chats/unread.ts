import { type QueryClient, useQuery } from "@tanstack/react-query";

import { chats, group } from "../../api/endpoints";
import type { ChatsList, GroupInfo } from "../../api/types";

const CHATS_KEY = ["chats"];
export const ROOM_KEY = ["group", "info"];
const REFRESH_MS = 15_000;

/** Private chats, shared by the chats tab and the tab bar badge. */
export function useChats(enabled = true) {
  return useQuery<ChatsList>({ queryKey: CHATS_KEY, queryFn: chats.list, refetchInterval: REFRESH_MS, enabled });
}

/** The room's header, last message and unread count. */
export function useRoomInfo(enabled = true) {
  return useQuery<GroupInfo>({ queryKey: ROOM_KEY, queryFn: group.info, refetchInterval: REFRESH_MS, enabled });
}

/** Unread messages in the room and the private chats together. */
export function useUnreadMessages(enabled: boolean): number {
  const list = useChats(enabled);
  const room = useRoomInfo(enabled);
  if (!enabled) return 0;
  return (list.data?.unreadTotal ?? 0) + (room.data?.group.unreadCount ?? 0);
}

export function refreshUnread(client: QueryClient) {
  void client.invalidateQueries({ queryKey: CHATS_KEY });
  void client.invalidateQueries({ queryKey: ROOM_KEY });
}

/** Clears the room's badge at once, then confirms it with the server. */
export async function markRoomRead(client: QueryClient) {
  // A refetch already on its way would bring the old count back.
  await client.cancelQueries({ queryKey: ROOM_KEY });
  client.setQueryData<GroupInfo>(ROOM_KEY, (cur) => (cur ? { group: { ...cur.group, unreadCount: 0 } } : cur));
  await group.read().catch(() => undefined);
  void client.invalidateQueries({ queryKey: ["notifications"] });
  await client.invalidateQueries({ queryKey: ROOM_KEY });
}

export const badgeText = (count: number) => (count > 99 ? "99+" : String(count));
