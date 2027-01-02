import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { push } from "../lib/nav";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

import { auth, notifications } from "../api/endpoints";
import { queryClient } from "./query";
import { deviceId } from "../api/tokens";
import { ensurePermission, isPushed, setPushed } from "../features/notifications/local";
import { target } from "../features/notifications/target";

// Show notifications that arrive while the app is open, like WhatsApp does.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
  });
}

/**
 * Gives the backend this phone's Firebase token (PATCH /auth/devices/:deviceId), so notifications
 * arrive with the app closed. Once the server confirms it pushes, the app raises its own only
 * while it is in front.
 * It does nothing on web, simulators and Expo Go, or in a build without google-services.json.
 */
async function registerForPush() {
  if (Platform.OS === "web" || !Device.isDevice) return;
  try {
    if (!(await ensurePermission())) return;
    const token = await Notifications.getDevicePushTokenAsync();
    if (typeof token.data !== "string" || !token.data) return;
    const answer = await auth.setPushToken(await deviceId(), token.data);
    setPushed(answer.push === true);
  } catch (error) {
    // The app keeps ringing by itself while it runs.
    console.warn("[notifications] no push", error);
  }
}

/**
 * A tap on a notification, whether the app was already running or the tap is what launched it.
 *
 * The notification carries its own id in `data.notificationId`, so the tap can clear it in the
 * app's list as well: reading it on the phone is reading it. A chat or a support thread marks its
 * own alerts read when it opens, which covers the other half of the same idea.
 */
function openFrom(response: Notifications.NotificationResponse | null | undefined) {
  if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;

  const id = typeof data.notificationId === "string" ? data.notificationId : null;
  if (id) {
    notifications
      .read(id)
      .then(() => {
        // The list, the badge and the counters all come off the same cache.
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
      })
      .catch(() => undefined);
  }

  const type = typeof data.type === "string" ? data.type : null;
  if (!type) return;
  const to = target({ type: type as never, data: data as Record<string, any> });
  if (to) push(to as never);
}

/** Registers the token when signed in, and opens the right screen when a notification is tapped. */
export function usePush(enabled: boolean) {
  useEffect(() => {
    // Push and its tap events don't exist on web.
    if (!enabled || Platform.OS === "web") return;
    registerForPush();
    // A tap that opened the app from closed, then taps while it's running.
    Notifications.getLastNotificationResponseAsync().then(openFrom).catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(openFrom);
    // Firebase replaces the token now and then, and a server that was asleep may have missed it.
    const renewed = Notifications.addPushTokenListener(() => { void registerForPush(); });
    const back = AppState.addEventListener("change", (state) => { if (state === "active" && !isPushed()) void registerForPush(); });
    return () => { sub.remove(); renewed.remove(); back.remove(); setPushed(false); };
  }, [enabled]);
}
