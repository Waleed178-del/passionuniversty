import type { TFunction } from "i18next";
import { COLLEGE_SLUGS, PROGRAM_LEVELS } from "@/lib/program-filters";

export type SearchEntry = {
  id: string;
  group: "pages" | "levels" | "colleges" | "faqs";
  title: string;
  subtitle?: string;
  to: string;
  search?: Record<string, string>;
};

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Builds the localized public-site search index. Pure — safe on server and client. */
export function buildSearchIndex(t: TFunction): SearchEntry[] {
  const entries: SearchEntry[] = [
    { id: "page-home", group: "pages", title: t("publicNav.home"), to: "/" },
    { id: "page-about", group: "pages", title: t("publicNav.about"), to: "/about" },
    { id: "page-programs", group: "pages", title: t("publicNav.programs"), to: "/programs-info" },
    {
      id: "page-admissions",
      group: "pages",
      title: t("publicNav.admissions"),
      to: "/admissions-info",
    },
    { id: "page-faqs", group: "pages", title: t("piu.nav.faqs"), to: "/faqs" },
    {
      id: "page-accreditations",
      group: "pages",
      title: t("piu.nav.accreditations"),
      to: "/accreditations",
    },
    { id: "page-news", group: "pages", title: t("piu.nav.news"), to: "/news" },
    { id: "page-contact", group: "pages", title: t("publicNav.contact"), to: "/contact" },
    { id: "page-apply", group: "pages", title: t("publicSearch.applyEntry"), to: "/apply" },
  ];

  for (const level of PROGRAM_LEVELS) {
    entries.push({
      id: `level-${level}`,
      group: "levels",
      title: t(`programsInfo.levels.${level}`),
      subtitle: t("publicNav.programs"),
      to: "/programs-info",
      search: { level },
    });
  }

  const colleges = asArray(t("piu.programs.colleges", { returnObjects: true }));
  COLLEGE_SLUGS.forEach((slug, index) => {
    const raw = colleges[index] as { name?: string; count?: number } | undefined;
    if (!raw?.name) return;
    entries.push({
      id: `college-${slug}`,
      group: "colleges",
      title: raw.name,
      subtitle:
        typeof raw.count === "number"
          ? `${raw.count} ${t("piu.programs.specializationsLabel")}`
          : undefined,
      to: "/programs-info",
      search: { college: slug },
    });
  });

  const faqs = asArray(t("piu.faqs.items", { returnObjects: true }));
  faqs.forEach((item, index) => {
    const faq = item as { q?: string; category?: string };
    if (!faq?.q) return;
    entries.push({
      id: `faq-${index}`,
      group: "faqs",
      title: faq.q,
      subtitle: faq.category
        ? t(`piu.faqs.categories.${faq.category}`, { defaultValue: t("piu.nav.faqs") })
        : t("piu.nav.faqs"),
      to: "/faqs",
    });
  });


  return entries;
}

/** Locale-tolerant normalization (Arabic diacritics/alef/ya folding) for text matching. */
export function normalizeSearchText(value: string): string {
  return normalize(value);
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u064b-\u0652\u0640\u200b-\u200f]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[ىي]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

export function filterSearchIndex(entries: SearchEntry[], query: string): SearchEntry[] {
  const q = normalize(query);
  if (!q) return entries;
  return entries.filter((entry) =>
    normalize(`${entry.title} ${entry.subtitle ?? ""}`).includes(q),
  );
}
