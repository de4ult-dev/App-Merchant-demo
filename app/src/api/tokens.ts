import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const ACCESS = "souq.access";
const REFRESH = "souq.refresh";

const store = {
  get: (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

let access: string | null = null;
let refresh: string | null = null;

const DEVICE = "souq.device";

/** A stable id for this phone: the backend keeps one session per device and reuses it on every login. */
export async function deviceId(): Promise<string> {
  const saved = await store.get(DEVICE);
  if (saved) return saved;
  const fresh = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  await store.set(DEVICE, fresh);
  return fresh;
}

export const tokens = {
  async load() {
    [access, refresh] = await Promise.all([store.get(ACCESS), store.get(REFRESH)]);
    return { access, refresh };
  },
  get access() {
    return access;
  },
  get refresh() {
    return refresh;
  },
  async save(a: string, r: string) {
    access = a;
    refresh = r;
    await Promise.all([store.set(ACCESS, a), store.set(REFRESH, r)]);
  },
  async clear() {
    access = null;
    refresh = null;
    await Promise.all([store.del(ACCESS), store.del(REFRESH)]);
  },
};
