import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import ar from "./ar.json";
import en from "./en.json";

export const DEFAULT_LOCALE = "ar";
export const SUPPORTED_LOCALES = ["ar", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

if (!i18n.isInitialized) {
  i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources: { ar: { translation: ar }, en: { translation: en } },
      lng: typeof window === "undefined" ? DEFAULT_LOCALE : undefined,
      fallbackLng: DEFAULT_LOCALE,
      supportedLngs: SUPPORTED_LOCALES as unknown as string[],
      interpolation: { escapeValue: false },
      detection: {
        // Cookie first: it is the only store the server can read, so it keeps
        // the SSR document direction in sync with the client.
        order: ["cookie", "localStorage", "navigator", "htmlTag"],
        lookupCookie: "piu.locale",
        lookupLocalStorage: "piu.locale",
        caches: ["cookie", "localStorage"],
        cookieMinutes: 60 * 24 * 365,
        cookieOptions: { path: "/", sameSite: "lax" },
      },
    });
}

export function isRtl(locale: string) {
  return locale.startsWith("ar");
}

/** Applies a locale synchronously (resources are bundled, so no I/O). */
export function applyLocale(locale: string) {
  if (i18n.language !== locale) i18n.changeLanguage(locale);
}

export default i18n;
