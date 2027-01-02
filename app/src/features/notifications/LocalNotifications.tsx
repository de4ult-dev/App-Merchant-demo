import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import type { AppNotification } from "../../api/types";
import { useSocketEvent } from "../../realtime/socket";
import { useAuth } from "../../state/auth";
import { refreshUnread } from "../chats/unread";
import { ensurePermission, isPushed, raiseLocal } from "./local";

/**
 * Raises on the phone what the server tells this socket about, each with its sound, and keeps the
 * lists fresh. With the app hidden or closed the server's push does it instead (lib/push.ts). It waits for a session: a socket opened without a
 * token is refused.
 */
export function LocalNotifications() {
  const qc = useQueryClient();
  const signedIn = useAuth((state) => state.status === "signedIn");
  const path = usePathname();

  useEffect(() => {
    if (signedIn) void ensurePermission();
  }, [signedIn]);

  useSocketEvent<{ notification: AppNotification }>(
    "notification:new",
    ({ notification }) => {
      if (!notification) return;
      if (notification.type === "chat_reply" || notification.type === "support_reply") refreshUnread(qc);
      if (notification.id) void qc.invalidateQueries({ queryKey: ["notifications"] });
      // Android shows a push only while the app is not in front; in front, it is ours to raise,
      // unless he is reading that very conversation.
      const inFront = AppState.currentState === "active";
      if (inFront ? path === conversation(notification) : isPushed()) return;
      void raiseLocal({
        id: notification.id,
        title: notification.title,
        body: notification.body,
        important: notification.followed === true,
        data: { ...notification.data, notificationId: notification.id, type: notification.type },
      });
    },
    signedIn,
  );

  return null;
}

/** The page a message is read on; null for anything that is not a message. */
function conversation({ type, data }: AppNotification): string | null {
  switch (type) {
    case "chat_reply": return `/chat/${data.chatId}`;
    case "support_reply": return "/support";
    case "mention": case "group_message": return "/room";
    default: return null;
  }
}
