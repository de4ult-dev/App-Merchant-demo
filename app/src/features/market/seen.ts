import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "souq.roomSeenAt";

/**
 * When he last had the room open. The chats screen reads it to tell him what is new since then,
 * and the room writes it every time it opens, so «new» means what he has not looked at yet rather
 * than what happens to be at the top of the board.
 */
export async function readRoomSeenAt(): Promise<number> {
  try {
    const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY);
    const at = Number(raw ?? 0);
    return Number.isFinite(at) ? at : 0;
  } catch {
    return 0;
  }
}

export async function markRoomSeen(at = Date.now()): Promise<void> {
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, String(at));
    else await SecureStore.setItemAsync(KEY, String(at));
  } catch {
    // A timestamp he cannot keep only costs him a repeated offer in the strip; nothing breaks.
  }
}
