import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LanguageToggle() {
  const { i18n, t } = useTranslation();
  const next = i18n.language.startsWith("ar") ? "en" : "ar";
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => i18n.changeLanguage(next)}
      aria-label={t("common.language")}
    >
      <Languages className="h-4 w-4" />
      <span className="ms-2">{next === "ar" ? "العربية" : "English"}</span>
    </Button>
  );
}
