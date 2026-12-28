import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { AppNotification } from "../../api/types";
import { useSocketEvent } from "../../realtime/socket";
import { useAuth } from "../../state/auth";
import { refreshUnread } from "../chats/unread";
import { ensureChannels, ensurePermission, raiseLocal } from "./local";

/**
 * The app's own notifications, raised on the phone.
 *
 * When the server tells this socket about a new notification, the app puts it in the shade with
 * its sound: followed items get one tone, everything else another. No
 * push service is involved, so this only happens while the app is running - in the foreground, or
 * in the background while Android keeps the socket alive.
 *
 * It waits for a session before touching the socket. Listening earlier built the app's only socket
 * with no token in the handshake, the server refused it, and that dead socket then swallowed every
 * notification of the session - the rows were in the list, the phone never rang.
 */
export function LocalNotifications() {
  const qc = useQueryClient();
  const signedIn = useAuth((state) => state.status === "signedIn");

  useEffect(() => {
    if (!signedIn) return;
    void ensureChannels();
    // Ask up front; without permission the phone shows nothing.
    void ensurePermission();
  }, [signedIn]);

  useSocketEvent<{ notification: AppNotification }>(
    "notification:new",
    ({ notification }) => {
      if (!notification) return;
      if (notification.category === "messages") refreshUnread(qc);
      if (__DEV__) console.log("[notifications] socket event", notification.type, "followed:", notification.followed === true);
      void raiseLocal({
        title: notification.title,
        body: notification.body,
        followed: notification.followed === true,
        data: { ...notification.data, notificationId: notification.id, type: notification.type },
      });
    },
    signedIn,
  );

  return null;
}
