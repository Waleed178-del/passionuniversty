/**
 * Language-independent identifiers used by /programs-info URL filters.
 * The visible names come from i18n; these slugs/keys never change per locale.
 */
export const COLLEGE_SLUGS = [
  "computing-ai",
  "business-administration",
  "diplomatic-political",
  "media-communication",
  "education-psychology",
  "humanities-social",
  "islamic-studies",
] as const;

export type CollegeSlug = (typeof COLLEGE_SLUGS)[number];

/**
 * Locale-independent English college names keyed by slug. Used where i18n is
 * unavailable or must stay stable — route head() metadata, URLs, emails.
 * The localized display names come from `piu.programs.colleges`.
 */
export const COLLEGE_NAMES_EN: Record<CollegeSlug, string> = {
  "computing-ai": "Computing & Artificial Intelligence",
  "business-administration": "International Business & Administration",
  "diplomatic-political": "Diplomatic & Political Relations",
  "media-communication": "Media & Communication Technologies",
  "education-psychology": "Educational & Psychological Sciences",
  "humanities-social": "Humanities & Social Sciences",
  "islamic-studies": "Developmental Islamic Studies",
};

export const PROGRAM_LEVELS = [
  "undergraduate",
  "masters",
  "doctorate",
  "certificates",
] as const;

export type ProgramLevel = (typeof PROGRAM_LEVELS)[number];

/** Indices into the localized `piu.programs.matrix` array for each level. */
export const LEVEL_MATRIX_INDICES: Record<ProgramLevel, number[]> = {
  undergraduate: [0, 1, 2, 3],
  masters: [4, 5],
  doctorate: [6, 7],
  certificates: [0, 1, 2],
};

/**
 * Live catalogue join keys. `faculties.code` and `programs.degree_level`
 * are the only stable identifiers in the database; these maps let public
 * components merge live rows with the localized college content.
 */
export const FACULTY_CODE_TO_SLUG: Record<string, CollegeSlug> = {
  CCA: "computing-ai",
  CIBA: "business-administration",
  CPSD: "diplomatic-political",
  MCT: "media-communication",
  CEPS: "education-psychology",
  CHSS: "humanities-social",
  CDIS: "islamic-studies",
};

/**
 * Colleges retired from the public FA25 catalogue. Old links keep working by
 * redirecting to the college index instead of 404-ing.
 */
export const RETIRED_COLLEGE_SLUGS = ["tourism-hospitality"] as const;

export const DEGREE_LEVEL_TO_PROGRAM_LEVEL: Record<string, ProgramLevel> = {
  preliminary_diploma: "undergraduate",
  bachelor: "undergraduate",
  master: "masters",
  doctorate: "doctorate",
};

/** Parses an untrusted query value into a college slug (or undefined). */
export function parseCollegeSlug(value: unknown): CollegeSlug | undefined {
  return typeof value === "string" && (COLLEGE_SLUGS as readonly string[]).includes(value)
    ? (value as CollegeSlug)
    : undefined;
}

/** Parses an untrusted query value into a programme level (or undefined). */
export function parseProgramLevel(value: unknown): ProgramLevel | undefined {
  return typeof value === "string" && (PROGRAM_LEVELS as readonly string[]).includes(value)
    ? (value as ProgramLevel)
    : undefined;
}
