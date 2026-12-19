import * as SecureStore from "expo-secure-store";
import { I18nManager, Platform } from "react-native";
import { create } from "zustand";

import i18n, { Lang } from "../i18n";

const KEY = "souq.lang";

async function read(): Promise<string | null> {
  if (Platform.OS === "web") return globalThis.localStorage?.getItem(KEY) ?? null;
  return SecureStore.getItemAsync(KEY);
}
async function write(value: string) {
  if (Platform.OS === "web") return globalThis.localStorage?.setItem(KEY, value);
  return SecureStore.setItemAsync(KEY, value);
}

interface SettingsState {
  lang: Lang;
  ready: boolean;
  load: () => Promise<void>;
  setLang: (lang: Lang) => Promise<void>;
}

/**
 * Arabic has to be laid out right to left, and the `direction` style the root view carries
 * is not enough on Android - it only reaches the Yoga tree on iOS and the web. Android
 * follows `I18nManager`, which is a native flag that only takes effect on the next launch,
 * so the store reports whether a restart is owed and the screen tells the user.
 */
export function applyDirection(lang: Lang): boolean {
  const wantRTL = lang === "ar";
  if (Platform.OS === "web") return false;
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL === wantRTL) return false;
  I18nManager.forceRTL(wantRTL);
  return true;
}

/** True when the language was switched and the app must be restarted to lay out correctly. */
export const needsDirectionRestart = (lang: Lang): boolean =>
  Platform.OS !== "web" && I18nManager.isRTL !== (lang === "ar");
export const useSettings = create<SettingsState>((set) => ({
  lang: "ar",
  ready: false,
  load: async () => {
    const saved = (await read().catch(() => null)) as Lang | null;
    const lang: Lang = saved === "en" ? "en" : "ar";
    await i18n.changeLanguage(lang);
    applyDirection(lang);
    set({ lang, ready: true });
  },
  setLang: async (lang) => {
    await i18n.changeLanguage(lang);
    set({ lang });
    await write(lang).catch(() => undefined);
    // Persisted now; the native flag lands on the next launch (see applyDirection).
    applyDirection(lang);
  },
}));

export const useLang = () => useSettings((s) => s.lang);
export const useIsRTL = () => useSettings((s) => s.lang === "ar");
