import { useEffect, useRef, useState, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import i18n, { applyLocale, isRtl, normaliseLocale } from "@/i18n/config";

function DirectionSync() {
  const { i18n: instance } = useTranslation();
  useEffect(() => {
    const apply = (lng: string) => {
      if (typeof document === "undefined") return;
      const locale = normaliseLocale(lng);
      document.documentElement.lang = locale;
      document.documentElement.dir = isRtl(locale) ? "rtl" : "ltr";
    };
    apply(instance.language);
    instance.on("languageChanged", apply);
    return () => {
      instance.off("languageChanged", apply);
    };
  }, [instance]);
  return null;
}

export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  /** Locale resolved on the server, so SSR markup matches the first client render. */
  initialLocale?: string;
}) {
  // Align i18next with the server-resolved locale exactly once, before the
  // first paint. Re-applying on every render would fight the language toggle.
  const aligned = useRef(false);
  if (!aligned.current) {
    aligned.current = true;
    if (initialLocale) applyLocale(initialLocale);
  }

  // Keep the tree mounted with a stable key per language so components that
  // cache formatted strings re-render on a switch instead of going stale.
  const [language, setLanguage] = useState(() => normaliseLocale(i18n.language));
  useEffect(() => {
    const onChange = (lng: string) => setLanguage(normaliseLocale(lng));
    i18n.on("languageChanged", onChange);
    setLanguage(normaliseLocale(i18n.language));
    return () => {
      i18n.off("languageChanged", onChange);
    };
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
      <DirectionSync />
      <div key={language} className="contents">
        {children}
      </div>
    </I18nextProvider>
  );
}
