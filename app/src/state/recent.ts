import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { create } from "zustand";

const KEY = "souq.recentSearches";

async function read(): Promise<string[]> {
  const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY);
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
async function write(list: string[]) {
  const raw = JSON.stringify(list);
  if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, raw);
  else await SecureStore.setItemAsync(KEY, raw);
}

/** The last searches on this phone, shown on the empty search screen (17). Kept on the device only. */
export const useRecent = create<{ list: string[]; loaded: boolean; load: () => void; add: (q: string) => void; clear: () => void }>((set, get) => ({
  list: [],
  loaded: false,
  load: () => {
    if (get().loaded) return;
    read().then((list) => set({ list, loaded: true })).catch(() => set({ loaded: true }));
  },
  add: (q) => {
    const v = q.trim();
    if (!v) return;
    const list = [v, ...get().list.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 8);
    set({ list });
    write(list).catch(() => undefined);
  },
  clear: () => {
    set({ list: [] });
    write([]).catch(() => undefined);
  },
}));
