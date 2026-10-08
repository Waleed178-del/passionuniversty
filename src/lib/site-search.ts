import type { TFunction } from "i18next";
import { COLLEGE_SLUGS, PROGRAM_LEVELS } from "@/lib/program-filters";

export type SearchEntry = {
  id: string;
  group: "pages" | "levels" | "colleges" | "faqs";
  title: string;
  subtitle?: string;
  to: string;
  hash?: string;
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
      to: "/admission-policy",
    },
    // FAQs and accreditations are anchored sections of the About page.
    { id: "page-faqs", group: "pages", title: t("piu.nav.faqs"), to: "/about", hash: "faqs" },
    {
      id: "page-accreditations",
      group: "pages",
      title: t("piu.nav.accreditations"),
      to: "/about",
      hash: "accreditations",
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
      to: `/programs-info/${slug}`,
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
      to: "/about",
      hash: "faqs",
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

/** Arabic letter -> Latin transliteration, longest sequences first. */
const TRANSLITERATION: Array<[RegExp, string]> = [
  [/ال(?=[\u0621-\u064a])/g, "al"],
  [/th/g, "th"],
  [/ث/g, "th"],
  [/ذ/g, "th"],
  [/ظ/g, "z"],
  [/ش/g, "sh"],
  [/خ/g, "kh"],
  [/غ/g, "gh"],
  [/ج/g, "j"],
  [/چ/g, "ch"],
  [/ا/g, "a"],
  [/آ/g, "a"],
  [/ب/g, "b"],
  [/پ/g, "p"],
  [/ت/g, "t"],
  [/ط/g, "t"],
  [/ح/g, "h"],
  [/ه/g, "h"],
  [/د/g, "d"],
  [/ض/g, "d"],
  [/ر/g, "r"],
  [/ز/g, "z"],
  [/س/g, "s"],
  [/ص/g, "s"],
  [/ع/g, "a"],
  [/ف/g, "f"],
  [/ق/g, "q"],
  [/ك/g, "k"],
  [/گ/g, "g"],
  [/ل/g, "l"],
  [/م/g, "m"],
  [/ن/g, "n"],
  [/و/g, "w"],
  [/ي/g, "y"],
  [/ى/g, "a"],
  [/ة/g, "a"],
  [/ء|ؤ|ئ/g, ""],
];

/**
 * Romanizes Arabic script so Arabic queries can match English text
 * (and vice versa) — e.g. "طب" -> "tb" matches "tibb"/"medicine" stems.
 */
export function transliterateArabic(value: string): string {
  let out = normalize(value);
  for (const [pattern, replacement] of TRANSLITERATION) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, " ").trim();
}

/** Drops vowels so transliteration variants ("tibb" vs "tb") still match. */
function skeleton(value: string): string {
  return value.replace(/[aeiou]/g, "").replace(/(.)\1+/g, "$1");
}

/** Bilingual aliases for site vocabulary that transliteration cannot bridge. */
const ALIASES: Array<[string[], string[]]> = [
  [["الرئيسية", "الصفحة الرئيسية"], ["home"]],
  [["عن", "من نحن", "حول"], ["about"]],
  [
    ["البرامج", "برنامج", "تخصص", "التخصصات"],
    ["programs", "program", "specialization"],
  ],
  [
    ["القبول", "التسجيل", "تقديم", "التقديم"],
    ["admissions", "apply", "application", "register"],
  ],
  [
    ["الأسئلة الشائعة", "اسئلة", "استفسارات"],
    ["faq", "faqs", "questions"],
  ],
  [
    ["الاعتمادات", "اعتماد"],
    ["accreditations", "accreditation"],
  ],
  [["الأخبار", "اخبار"], ["news"]],
  [["اتصل", "تواصل", "التواصل"], ["contact"]],
  [
    ["بكالوريوس", "اجازة"],
    ["bachelor", "bachelors", "undergraduate"],
  ],
  [
    ["الدرجات العلمية", "البرامج الأكاديمية", "درجة علمية"],
    ["degrees", "programs", "programmes"],
  ],
  [["ماجستير"], ["master", "masters"]],
  [
    ["دكتوراه", "دكتوراة", "الدكتوراه", "الدكتوراة"],
    ["phd", "doctorate", "doctoral"],
  ],
  [["فخرية", "الدكتوراه الفخرية"], ["honorary"]],
  [["تحضيري", "الدبلوم التحضيري"], ["preparatory"]],
  [["دبلوم"], ["diploma"]],
  [
    ["دورة", "دورات", "تدريب"],
    ["course", "courses", "training"],
  ],
  [
    ["كلية", "كليات"],
    ["college", "colleges", "faculty"],
  ],
  [
    ["طب", "الطب"],
    ["medicine", "medical"],
  ],
  [["صيدلة"], ["pharmacy"]],
  [["هندسة"], ["engineering"]],
  [
    ["شريعة", "الشريعة"],
    ["sharia", "islamic"],
  ],
  [["حقوق", "قانون"], ["law"]],
  [
    ["اقتصاد", "ادارة", "اعمال"],
    ["economics", "business", "management"],
  ],
  [["تربية", "تعليم"], ["education"]],
  [
    ["حاسوب", "معلوماتية", "برمجة"],
    ["computer", "informatics", "it", "software"],
  ],
  [
    ["رسوم", "اقساط", "دفع"],
    ["fees", "tuition", "installments", "payment"],
  ],
  [
    ["منح", "منحة"],
    ["scholarship", "scholarships"],
  ],
  [
    ["امتحان", "امتحانات"],
    ["exam", "exams", "examination"],
  ],
  [
    ["شهادة", "شهادات", "وثيقة"],
    ["certificate", "certificates", "document", "documents"],
  ],
  [
    ["طالب", "طلاب"],
    ["student", "students"],
  ],
  [
    ["مدرس", "مدرب", "معلم"],
    ["teacher", "instructor", "trainer"],
  ],
  [
    ["دعم", "مساعدة"],
    ["support", "help"],
  ],
];

function aliasTerms(value: string): string[] {
  const n = normalize(value);
  const out: string[] = [];
  for (const [arabic, english] of ALIASES) {
    if (arabic.some((a) => n.includes(normalize(a)))) out.push(...english);
    if (english.some((e) => n.includes(e))) out.push(...arabic.map((a) => normalize(a)));
  }
  return out;
}

function keys(value: string): string[] {
  const n = normalize(value);
  const tr = transliterateArabic(value);
  return Array.from(new Set([n, tr, skeleton(tr), skeleton(n), ...aliasTerms(value)])).filter(
    Boolean,
  );
}

/** True when `query` matches `haystack` across Arabic/English scripts. */
export function searchMatches(haystack: string, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  const hayKeys = keys(haystack);
  const queryKeys = keys(query);
  return queryKeys.some((qk) => qk.length > 1 && hayKeys.some((hk) => hk.includes(qk)));
}

export function filterSearchIndex(entries: SearchEntry[], query: string): SearchEntry[] {
  const q = normalize(query);
  if (!q) return entries;
  return entries.filter((entry) => searchMatches(`${entry.title} ${entry.subtitle ?? ""}`, query));
}
