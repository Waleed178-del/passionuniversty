import { useTranslation } from "react-i18next";

export function useLocaleName() {
  const { i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  return function pick<
    T extends {
      name_ar?: string | null;
      name_en?: string | null;
      title_ar?: string | null;
      title_en?: string | null;
      full_name_ar?: string | null;
      full_name_en?: string | null;
    },
  >(row: T): string {
    if ("title_ar" in row || "title_en" in row)
      return (isAr ? row.title_ar : row.title_en) || row.title_en || row.title_ar || "";
    if ("full_name_ar" in row || "full_name_en" in row)
      return (
        (isAr ? row.full_name_ar : row.full_name_en) || row.full_name_en || row.full_name_ar || ""
      );
    return (isAr ? row.name_ar : row.name_en) || row.name_en || row.name_ar || "";
  };
}
