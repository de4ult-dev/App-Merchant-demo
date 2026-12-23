import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

/**
 * Two sounds, two channels.
 *
 * Android keeps a channel's sound for ever once the channel exists: changing the sound in code
 * does nothing to a channel the phone has already created. The only way to change it is a new
 * channel id, which is why each id carries a version - bump the version when a sound changes and
 * the phone creates the channel again with the new sound. The old channel stays behind in the
 * phone's settings until he deletes it there; nothing in the app can remove it for him.
 */
const CHANNEL_VERSION = 1;
export const CHANNEL = {
  followed: `followed-v${CHANNEL_VERSION}`,
  other: `other-v${CHANNEL_VERSION}`,
} as const;

export const SOUND = {
  followed: "followed.wav",
  other: "other.wav",
} as const;

let ready = false;

/** Create the two channels once per launch. Android 8+ needs the sound on the channel, not on the
 *  notification, for it to play at all. */
export async function ensureChannels(): Promise<void> {
  if (ready || Platform.OS !== "android") return;
  ready = true;
  await Notifications.setNotificationChannelAsync(CHANNEL.followed, {
    name: "متابَعاتك",
    description: "أسعار الموديلات والماركات اللي بتتابعها، والطلبات بتاعتك، والمحادثات المثبتة.",
    importance: AndroidImportance.HIGH,
    sound: SOUND.followed,
  }).catch(() => undefined);
  await Notifications.setNotificationChannelAsync(CHANNEL.other, {
    name: "إشعارات تانية",
    description: "كل الإشعارات اللي مش من حاجة بتتابعها.",
    importance: AndroidImportance.DEFAULT,
    sound: SOUND.other,
  }).catch(() => undefined);
}

/** Whether the phone will show what we send, asking once if it has never been asked. */
export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const current = await Notifications.getPermissionsAsync().catch(() => null);
  if (current?.granted) return true;
  const asked = await Notifications.requestPermissionsAsync().catch(() => null);
  return asked?.granted === true;
}

/**
 * Put a notification in the shade from inside the app.
 *
 * This is a local notification: it needs no push service, and it works in a development build
 * while the app is running. Nothing here can fire when the app is killed - only a push can.
 */
export async function raiseLocal(input: { title: string; body?: string; followed: boolean; data?: Record<string, unknown> }) {
  if (Platform.OS === "web") return;
  await ensureChannels();
  const channelId = input.followed ? CHANNEL.followed : CHANNEL.other;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: input.title,
      body: input.body ?? "",
      data: input.data ?? {},
      sound: input.followed ? SOUND.followed : SOUND.other,
    },
    trigger: Platform.OS === "android" ? { channelId } : null,
  }).catch((error) => {
    // Silence here is what hid this whole path: say it out loud in development.
    if (__DEV__) console.warn("[notifications] could not raise", error);
  });
}
