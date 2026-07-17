import { useEffect, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import i18n, { isRtl } from "@/i18n/config";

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

export function I18nProvider({ children }: { children: ReactNode }) {
  return (
    <I18nextProvider i18n={i18n}>
      <DirectionSync />
      {children}
    </I18nextProvider>
  );
}
