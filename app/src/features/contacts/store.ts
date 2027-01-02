import * as FileSystem from "expo-file-system/legacy";

/**
 * What the phone knows about a matched contact: the name *it* saved for them, the shop name
 * the server sent, and the hash that matched. The server never sends the name, so this file
 * is the only place it exists.
 */
export type ContactEntry = { userId: string; name: string; shopName: string | null };

const FILE = `${FileSystem.documentDirectory ?? ""}contacts-map.json`;

let map: Record<string, ContactEntry> = {};
let loaded = false;

/** Opening the screen again soon after shows the saved list instead of reading everything again. */
const FRESH_MS = 30 * 60 * 1000;
let syncedAt = 0;
export const syncedRecently = () => Date.now() - syncedAt < FRESH_MS;

export async function loadContactMap(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const info = await FileSystem.getInfoAsync(FILE);
    if (!info.exists) return;
    const raw = await FileSystem.readAsStringAsync(FILE);
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") map = parsed as Record<string, ContactEntry>;
  } catch {
    // A corrupt or missing file just means no names yet; the next sync writes it again.
  }
}

async function save(): Promise<void> {
  try {
    await FileSystem.writeAsStringAsync(FILE, JSON.stringify(map));
  } catch {
    // Private mode or a full disk: the names stay for this session only.
  }
}

export async function replaceContactMap(entries: ContactEntry[]): Promise<void> {
  map = Object.fromEntries(entries.map((entry) => [entry.userId, entry]));
  syncedAt = Date.now();
  await save();
}

/** Synchronous on purpose: the chat list and the chat header render from it. */
export function contactNameFor(userId?: string | null): string | null {
  if (!userId) return null;
  return map[userId]?.name ?? null;
}

export function contactEntryFor(userId?: string | null): ContactEntry | null {
  if (!userId) return null;
  return map[userId] ?? null;
}

/** On sign-out: the next account on this phone has its own list. */
export async function clearContactMap(): Promise<void> {
  map = {};
  syncedAt = 0;
  await save();
}

export function matchedContacts(): ContactEntry[] {
  return Object.values(map).sort((a, b) => a.name.localeCompare(b.name));
}
