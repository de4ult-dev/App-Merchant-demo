import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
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
 * The app language. Arabic is the default. Direction follows the language through a
 * `direction` style on the root view, so switching needs no app reload (and works in Expo Go).
 */
export const useSettings = create<SettingsState>((set) => ({
  lang: "ar",
  ready: false,
  load: async () => {
    const saved = (await read().catch(() => null)) as Lang | null;
    const lang: Lang = saved === "en" ? "en" : "ar";
    await i18n.changeLanguage(lang);
    set({ lang, ready: true });
  },
  setLang: async (lang) => {
    await i18n.changeLanguage(lang);
    set({ lang });
    await write(lang).catch(() => undefined);
  },
}));

export const useLang = () => useSettings((s) => s.lang);
export const useIsRTL = () => useSettings((s) => s.lang === "ar");
