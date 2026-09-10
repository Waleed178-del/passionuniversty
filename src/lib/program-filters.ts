/**
 * Language-independent identifiers used by /programs-info URL filters.
 * The visible names come from i18n; these slugs/keys never change per locale.
 */
export const COLLEGE_SLUGS = [
  "computing-ai",
  "media-communication",
  "islamic-studies",
  "education-psychology",
  "business-administration",
  "humanities-social",
  "tourism-hospitality",
] as const;

export type CollegeSlug = (typeof COLLEGE_SLUGS)[number];

/**
 * Locale-independent English college names keyed by slug. Used where i18n is
 * unavailable or must stay stable — route head() metadata, URLs, emails.
 * The localized display names come from `piu.programs.colleges`.
 */
export const COLLEGE_NAMES_EN: Record<CollegeSlug, string> = {
  "computing-ai": "Computing & Artificial Intelligence",
  "media-communication": "Media & Communication Technologies",
  "islamic-studies": "Developmental Islamic Studies",
  "education-psychology": "Educational & Psychological Sciences",
  "business-administration": "International Business & Administration",
  "humanities-social": "Humanities & Social Sciences",
  "tourism-hospitality": "Tourism & Hospitality Management",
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
  undergraduate: [0, 1],
  masters: [2, 3],
  doctorate: [4, 5],
  certificates: [6],
};

/**
 * Live catalogue join keys. `faculties.code` and `programs.degree_level`
 * are the only stable identifiers in the database; these maps let public
 * components merge live rows with the localized college content.
 */
export const FACULTY_CODE_TO_SLUG: Record<string, CollegeSlug> = {
  CAI: "computing-ai",
  MCT: "media-communication",
  DIS: "islamic-studies",
  EPS: "education-psychology",
  IBA: "business-administration",
  HSS: "humanities-social",
  THM: "tourism-hospitality",
};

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
