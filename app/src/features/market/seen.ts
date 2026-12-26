import * as SecureStore from "expo-secure-store";
import { useEffect, useSyncExternalStore } from "react";
import { Platform } from "react-native";

const KEY = "souq.roomSeenAt";

/**
 * When the room was last open, used to count what is new on the chats tab. Kept in memory so a
 * screen sees an update immediately, and persisted for the next launch.
 */
let seenAt: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

async function load(): Promise<void> {
  if (seenAt !== null) return;
  try {
    const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY);
    const at = Number(raw ?? 0);
    seenAt = Number.isFinite(at) ? at : 0;
  } catch {
    seenAt = 0;
  }
  emit();
}

export function markRoomSeen(at = Date.now()): void {
  seenAt = at;
  emit();
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, String(at));
    else void SecureStore.setItemAsync(KEY, String(at)).catch(() => undefined);
  } catch {
    // Losing the timestamp only means an offer may show as new again.
  }
}

/** The last time the room was open, or null until it has been read from storage. */
export function useRoomSeenAt(): number | null {
  useEffect(() => {
    void load();
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => seenAt,
  );
}
