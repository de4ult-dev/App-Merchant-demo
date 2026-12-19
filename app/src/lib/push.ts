import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

import { auth } from "../api/endpoints";
import { deviceId } from "../api/tokens";
import { target } from "../features/notifications/target";
import i18n from "../i18n";

// Show notifications that arrive while the app is open, like WhatsApp does.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
  });
}

/**
 * Asks for permission once, then gives the backend this phone's FCM/APNs token
 * (PATCH /auth/devices/:deviceId). It quietly does nothing on web, simulators, and Expo Go,
 * where remote push isn't available: it needs a development or store build with Firebase set up.
 */
export async function registerForPush() {
  if (Platform.OS === "web" || !Device.isDevice) return;
  try {
    if (Platform.OS === "android") {
      // Android 13+ only shows the permission prompt once a channel exists.
      await Notifications.setNotificationChannelAsync("default", {
        name: i18n.t("pushNotif.channel"),
        importance: AndroidImportance.HIGH,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;
    const token = await Notifications.getDevicePushTokenAsync();
    if (typeof token.data !== "string" || !token.data) return;
    await auth.setPushToken(await deviceId(), token.data);
  } catch {
    // Expo Go, no Firebase config, or offline: the app works without push.
  }
}

function openFrom(response: Notifications.NotificationResponse | null | undefined) {
  if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
  const type = typeof data.type === "string" ? data.type : null;
  if (!type) return;
  const to = target({ type: type as never, data: data as Record<string, any> });
  if (to) router.push(to as never);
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
    return () => sub.remove();
  }, [enabled]);
}
