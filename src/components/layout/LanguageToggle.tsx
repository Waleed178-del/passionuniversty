import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { persistLocale } from "@/i18n/config";

export function LanguageToggle() {
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const next = i18n.language.startsWith("ar") ? "en" : "ar";

  const switchTo = async () => {
    await persistLocale(next);
    // Loaders resolved the previous locale on the server; refresh them so
    // server-rendered copy matches the new language.
    void router.invalidate();
  };

  return (
    <Button variant="ghost" size="sm" onClick={switchTo} aria-label={t("common.language")}>
      <Languages className="h-4 w-4" />
      <span className="ms-2">{next === "ar" ? "العربية" : "English"}</span>
    </Button>
  );
}
