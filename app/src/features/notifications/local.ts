import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

/**
 * Two channels, two sounds: the app's own chime for what matters to the merchant (a new offer, a
 * phone he follows, an answer to him) and the phone's usual sound for the rest.
 *
 * Android never changes the sound of a channel it already has. A new sound needs a new id, so
 * bump the version, add the old ids to RETIRED, and change backend push.service.ts with it.
 */
const CHANNEL = { important: "important-v2", ordinary: "ordinary-v2" } as const;
const RETIRED = ["followed-v1", "other-v1", "default"];
const IMPORTANT_SOUND = "important.wav";

/** True once the server pushes to this phone, so a closed or hidden app need not raise anything. */
let pushed = false;
export const isPushed = () => pushed;
export const setPushed = (value: boolean) => { pushed = value; };

let ready: Promise<void> | null = null;

/** Android plays the channel's sound, not the notification's, so the channels must come first. */
export function ensureChannels(): Promise<void> {
  if (Platform.OS !== "android") return Promise.resolve();
  ready ??= createChannels().catch(() => { ready = null; });
  return ready;
}

async function createChannels() {
  await Notifications.setNotificationChannelAsync(CHANNEL.important, {
    name: "العروض والمهم",
    description: "العروض الجديدة، والموديلات اللي بتتابعها، والردود عليك في البورصة.",
    importance: AndroidImportance.HIGH,
    sound: IMPORTANT_SOUND,
    vibrationPattern: [0, 180, 90, 180],
  });
  // No sound named: the phone's own default.
  await Notifications.setNotificationChannelAsync(CHANNEL.ordinary, {
    name: "إشعارات تانية",
    description: "الرسايل والأخبار وباقي الإشعارات.",
    importance: AndroidImportance.HIGH,
  });
  await Promise.all(RETIRED.map((id) => Notifications.deleteNotificationChannelAsync(id).catch(() => undefined)));
}

/** Whether the phone will show what we send, asking once if it has never been asked. */
export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  // Android 13 only asks once a channel exists.
  await ensureChannels();
  const current = await Notifications.getPermissionsAsync().catch(() => null);
  if (current?.granted) return true;
  const asked = await Notifications.requestPermissionsAsync().catch(() => null);
  return asked?.granted === true;
}

/**
 * Puts a notification in the shade from inside the app. It needs no push service and works while
 * the app is running; only a push can reach a phone whose app is closed.
 */
export async function raiseLocal(input: { id?: string | null; title: string; body?: string; important: boolean; data?: Record<string, unknown> }) {
  if (Platform.OS === "web") return;
  await ensureChannels();
  await Notifications.scheduleNotificationAsync({
    // The push carries the same id, so if both arrive one replaces the other.
    ...(input.id ? { identifier: input.id } : {}),
    content: {
      title: input.title,
      body: input.body ?? "",
      data: input.data ?? {},
      sound: input.important ? IMPORTANT_SOUND : "default",
    },
    trigger: Platform.OS === "android" ? { channelId: input.important ? CHANNEL.important : CHANNEL.ordinary } : null,
  }).catch((error) => console.warn("[notifications] could not raise", error));
}
