import { dehydrate, type DehydratedState, hydrate } from "@tanstack/react-query";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

import type { MyMerchant, User } from "../api/types";
import type { Thread, ThreadMessage } from "../features/chat/thread";
import { queryClient } from "./query";

/**
 * What the app shows the moment it opens: who is signed in, the chats and their last messages,
 * and the offers. Kept in the app's private folder and erased on sign-out. No tokens in here.
 */
interface Snapshot {
  session: { user: User; merchant: MyMerchant };
  cache: DehydratedState;
}

const VERSION = 1;
const NAME = `snapshot-v${VERSION}.json`;
const SAVE_DELAY_MS = 2000;
/** The lists and threads worth opening with. Everything else is asked for again. */
const KEPT = new Set(["chats", "group", "thread", "board-open", "room-posts"]);

const store = Platform.OS === "web"
  ? {
    read: async () => globalThis.localStorage?.getItem(NAME) ?? null,
    write: async (text: string) => globalThis.localStorage?.setItem(NAME, text),
    erase: async () => globalThis.localStorage?.removeItem(NAME),
  }
  : {
    read: () => FileSystem.readAsStringAsync(FileSystem.documentDirectory + NAME),
    write: (text: string) => FileSystem.writeAsStringAsync(FileSystem.documentDirectory + NAME, text),
    erase: () => FileSystem.deleteAsync(FileSystem.documentDirectory + NAME, { idempotent: true }),
  };

let session: Snapshot["session"] | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

const isKept = (key: readonly unknown[]) => KEPT.has(String(key[0])) || (key[0] === "market" && KEPT.has(String(key[1])));

async function save() {
  if (!session) return;
  const cache = dehydrate(queryClient, { shouldDehydrateQuery: (query) => query.state.status === "success" && isKept(query.queryKey), shouldDehydrateMutation: () => false });
  // A full disk only costs the quick start.
  await store.write(JSON.stringify({ session, cache } satisfies Snapshot)).catch(() => undefined);
}

function saveSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => { void save(); }, SAVE_DELAY_MS);
}

queryClient.getQueryCache().subscribe((event) => {
  if (session && event.type === "updated" && event.action.type === "success" && isKept(event.query.queryKey)) saveSoon();
});

/** Remembers who is signed in. Without a shop profile there is nothing to open with yet. */
export function keepSession(user: User | null, merchant: MyMerchant | null) {
  session = user && merchant ? { user, merchant } : null;
  if (session) saveSoon();
}

export async function eraseSnapshot() {
  session = null;
  clearTimeout(timer);
  await store.erase().catch(() => undefined);
}

/** Puts the last snapshot back in memory and says who it belongs to. */
export async function openSnapshot(): Promise<Snapshot["session"] | null> {
  try {
    const text = await store.read();
    if (!text) return null;
    const saved = JSON.parse(text) as Snapshot;
    if (!saved.session?.user || !saved.session.merchant) return null;
    hydrate(queryClient, saved.cache);
    for (const [key, thread] of queryClient.getQueriesData<Thread<ThreadMessage>>({ queryKey: ["thread"] })) {
      if (thread) queryClient.setQueryData(key, { ...thread, messages: thread.messages.flatMap(settle) });
    }
    session = saved.session;
    return session;
  } catch {
    return null;
  }
}

/** A message the app was closed on is offered again; a file that was still going up is gone. */
function settle(message: ThreadMessage): ThreadMessage[] {
  if (!message.pending && !message.failed) return [message];
  return message.body ? [{ ...message, attachments: [], pending: false, failed: true }] : [];
}
