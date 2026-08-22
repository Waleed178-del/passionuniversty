import { useTranslation } from "react-i18next";

/**
 * Locale-aware short date formatter that follows the active UI language.
 * `Date.toLocaleDateString()` with no argument uses the *browser* locale,
 * which ignores an in-app language switch (e.g. Arabic UI on an English OS).
 */
export function useFormatDate() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith("ar") ? "ar-SY" : "en-GB";
  return (value: string | Date | null | undefined): string => {
    if (!value) return "—";
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
  };
}
