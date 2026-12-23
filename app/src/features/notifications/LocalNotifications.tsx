import { useEffect } from "react";

import type { AppNotification } from "../../api/types";
import { useSocketEvent } from "../../realtime/socket";
import { ensureChannels, raiseLocal } from "./local";

/**
 * The app's own notifications, raised on the phone.
 *
 * When the server tells this socket about a new notification, the app puts it in the shade with
 * the sound that belongs to it: his followed things get one tone, everything else the other. No
 * push service is involved, so this only happens while the app is running - in the foreground, or
 * in the background while Android keeps the socket alive.
 */
export function LocalNotifications() {
  useEffect(() => {
    void ensureChannels();
  }, []);

  useSocketEvent<{ notification: AppNotification }>("notification:new", ({ notification }) => {
    if (!notification) return;
    void raiseLocal({
      title: notification.title,
      body: notification.body,
      followed: notification.followed === true,
      data: { ...notification.data, notificationId: notification.id, type: notification.type },
    });
  });

  return null;
}
