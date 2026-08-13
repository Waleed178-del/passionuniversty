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
