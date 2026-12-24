import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import ar from "./ar";
import en from "./en";

export type Lang = "ar" | "en";
const KEY = "souq.dashboard.lang";
const saved = (localStorage.getItem(KEY) as Lang | null) ?? "ar";

i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en } },
  lng: saved,
  fallbackLng: "ar",
  interpolation: { escapeValue: false },
});

export function setLang(l: Lang) {
  localStorage.setItem(KEY, l);
  i18n.changeLanguage(l);
}

export default i18n;
