import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import ar from "./ar.json";
import en from "./en.json";

export const DEFAULT_LOCALE = "ar";
export const SUPPORTED_LOCALES = ["ar", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_STORE_KEY = "piu.locale";

if (!i18n.isInitialized) {
  i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources: { ar: { translation: ar }, en: { translation: en } },
      lng: typeof window === "undefined" ? DEFAULT_LOCALE : undefined,
      fallbackLng: DEFAULT_LOCALE,
      supportedLngs: SUPPORTED_LOCALES as unknown as string[],
      // The server can only read the cookie, so ignore `navigator`/`htmlTag`:
      // a browser preferring English would otherwise disagree with the
      // Arabic-by-default SSR markup and flip the layout after hydration.
      load: "languageOnly",
      nonExplicitSupportedLngs: true,
      interpolation: { escapeValue: false },
      // Resources are bundled, so there is nothing to suspend on. Disabling
      // suspense avoids blank frames while switching languages.
      react: { useSuspense: false },
      detection: {
        order: ["cookie", "localStorage"],
        lookupCookie: LOCALE_STORE_KEY,
        lookupLocalStorage: LOCALE_STORE_KEY,
        caches: ["cookie", "localStorage"],
        cookieMinutes: 60 * 24 * 365,
        cookieOptions: { path: "/", sameSite: "lax" },
      },
    });
}

export function isRtl(locale: string) {
  return locale.startsWith("ar");
}

export function normaliseLocale(value: string | null | undefined): Locale {
  const short = (value ?? "").trim().toLowerCase().slice(0, 2);
  return (SUPPORTED_LOCALES as readonly string[]).includes(short)
    ? (short as Locale)
    : DEFAULT_LOCALE;
}

/** Applies a locale synchronously (resources are bundled, so no I/O). */
export function applyLocale(locale: string) {
  const next = normaliseLocale(locale);
  if (normaliseLocale(i18n.language) !== next) i18n.changeLanguage(next);
}

/**
 * Persists the locale in the cookie the server reads, then switches i18next.
 * Writing the cookie ourselves (instead of relying on detector caching alone)
 * guarantees the next SSR render agrees with the client.
 */
export function persistLocale(locale: string) {
  const next = normaliseLocale(locale);
  if (typeof document !== "undefined") {
    document.cookie = `${LOCALE_STORE_KEY}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    try {
      window.localStorage.setItem(LOCALE_STORE_KEY, next);
    } catch {
      // storage can be blocked (private mode); the cookie is enough
    }
    document.documentElement.lang = next;
    document.documentElement.dir = isRtl(next) ? "rtl" : "ltr";
  }
  return i18n.changeLanguage(next);
}

export default i18n;
