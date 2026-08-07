/**
 * Server-side locale resolution.
 *
 * The document direction must be correct in the very first byte of HTML, so the
 * locale is read from the `piu.locale` cookie on the server instead of being
 * discovered after hydration (which would flash an LTR layout for Arabic users).
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from "@/i18n/config";

export const LOCALE_COOKIE = "piu.locale";

function normalise(value: string | undefined | null): Locale {
  if (!value) return DEFAULT_LOCALE;
  const short = value.trim().toLowerCase().slice(0, 2);
  return (SUPPORTED_LOCALES as readonly string[]).includes(short)
    ? (short as Locale)
    : DEFAULT_LOCALE;
}

/** Locale for the current request, from cookie, falling back to Arabic. */
export const getRequestLocale = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ locale: Locale }> => {
    return { locale: normalise(getCookie(LOCALE_COOKIE)) };
  },
);
