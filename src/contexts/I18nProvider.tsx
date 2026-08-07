import { useEffect, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import i18n, { applyLocale, isRtl } from "@/i18n/config";

function DirectionSync() {
  const { i18n: instance } = useTranslation();
  useEffect(() => {
    const apply = (lng: string) => {
      if (typeof document === "undefined") return;
      document.documentElement.lang = lng;
      document.documentElement.dir = isRtl(lng) ? "rtl" : "ltr";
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
  if (initialLocale) applyLocale(initialLocale);

  return (
    <I18nextProvider i18n={i18n}>
      <DirectionSync />
      {children}
    </I18nextProvider>
  );
}
