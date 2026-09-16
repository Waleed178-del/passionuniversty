/**
 * The public academic-programme catalogue.
 *
 * Isomorphic and pure: no imports, no i18n, no data access. Copy lives in the
 * translation catalogues under `academicPrograms.*`; the live `programs` table
 * remains the source of truth for bachelor specialisations, and a staff drift
 * check compares the two.
 *
 * Money is stored numerically and rendered with an `en-US` formatter so both
 * locales show the same figures (Arabic-Indic digits would misread a price).
 */

export const PROGRAM_SLUGS = [
  "preparatory-diploma",
  "bachelor",
  "master-qualifying",
  "master-academic",
  "phd-qualifying",
  "phd-academic",
  "honorary-doctorate",
] as const;

export type ProgramSlug = (typeof PROGRAM_SLUGS)[number];

export const CERTIFICATE_CODES = [
  "basic_education_9",
  "general_secondary",
  "preparatory_diploma",
  "bachelor",
  "master_qualifying",
  "master_academic",
] as const;

export type CertificateCode = (typeof CERTIFICATE_CODES)[number];

export interface AcademicProgram {
  slug: ProgramSlug;
  /** The live public route for this programme. */
  route: string;
  kind: "preparatory" | "undergraduate" | "graduate" | "honorary";
  track: "general" | "qualifying" | "academic" | "honorary";
  /** Ladder position; `null` means off-track (honorary). */
  level: 0 | 1 | 2 | 3 | null;
  titleKey: string;
  durationKey: string | null;
  /** Credit hours plus the unit they are counted in (never a bare number). */
  credits: { value: number; unit: "total" | "perSemester" } | null;
  totalCostUsd: number;
  requirementKey: string;
  eligibleCertificates: readonly CertificateCode[];
  requiresFacultySelection: boolean;
}

export const ACADEMIC_PROGRAMS: readonly AcademicProgram[] = [
  {
    slug: "preparatory-diploma",
    route: "/degrees/preparatory-diploma",
    kind: "preparatory",
    track: "general",
    level: 0,
    titleKey: "academicPrograms.preparatory-diploma.title",
    durationKey: "academicPrograms.preparatory-diploma.duration",
    credits: { value: 24, unit: "total" },
    totalCostUsd: 1000,
    requirementKey: "academicPrograms.preparatory-diploma.requirement",
    eligibleCertificates: ["basic_education_9"],
    requiresFacultySelection: false,
  },
  {
    slug: "bachelor",
    route: "/degrees/bachelor",
    kind: "undergraduate",
    track: "general",
    level: 1,
    titleKey: "academicPrograms.bachelor.title",
    durationKey: "academicPrograms.bachelor.duration",
    credits: { value: 132, unit: "total" },
    totalCostUsd: 4600,
    requirementKey: "academicPrograms.bachelor.requirement",
    eligibleCertificates: ["general_secondary", "preparatory_diploma"],
    requiresFacultySelection: true,
  },
  {
    slug: "master-qualifying",
    route: "/degrees/master/qualifying",
    kind: "graduate",
    track: "qualifying",
    level: 2,
    titleKey: "academicPrograms.master-qualifying.title",
    durationKey: "academicPrograms.master-qualifying.duration",
    credits: { value: 36, unit: "total" },
    totalCostUsd: 4400,
    requirementKey: "academicPrograms.master-qualifying.requirement",
    eligibleCertificates: ["bachelor"],
    requiresFacultySelection: true,
  },
  {
    slug: "master-academic",
    route: "/degrees/master/academic",
    kind: "graduate",
    track: "academic",
    level: 2,
    titleKey: "academicPrograms.master-academic.title",
    durationKey: "academicPrograms.master-academic.duration",
    credits: { value: 12, unit: "perSemester" },
    totalCostUsd: 5400,
    requirementKey: "academicPrograms.master-academic.requirement",
    eligibleCertificates: ["bachelor"],
    requiresFacultySelection: true,
  },
  {
    slug: "phd-qualifying",
    route: "/degrees/phd/qualifying",
    kind: "graduate",
    track: "qualifying",
    level: 3,
    titleKey: "academicPrograms.phd-qualifying.title",
    durationKey: "academicPrograms.phd-qualifying.duration",
    credits: { value: 48, unit: "total" },
    totalCostUsd: 5400,
    requirementKey: "academicPrograms.phd-qualifying.requirement",
    eligibleCertificates: ["master_qualifying", "master_academic"],
    requiresFacultySelection: true,
  },
  {
    slug: "phd-academic",
    route: "/degrees/phd/academic",
    kind: "graduate",
    track: "academic",
    level: 3,
    titleKey: "academicPrograms.phd-academic.title",
    durationKey: "academicPrograms.phd-academic.duration",
    credits: { value: 12, unit: "perSemester" },
    totalCostUsd: 6400,
    requirementKey: "academicPrograms.phd-academic.requirement",
    eligibleCertificates: ["master_academic"],
    requiresFacultySelection: true,
  },
  {
    slug: "honorary-doctorate",
    route: "/degrees/honorary",
    kind: "honorary",
    track: "honorary",
    level: null,
    titleKey: "academicPrograms.honorary-doctorate.title",
    durationKey: null,
    credits: null,
    totalCostUsd: 4000,
    requirementKey: "academicPrograms.honorary-doctorate.requirement",
    eligibleCertificates: [],
    requiresFacultySelection: false,
  },
];

const BY_SLUG = new Map<ProgramSlug, AcademicProgram>(
  ACADEMIC_PROGRAMS.map((program) => [program.slug, program]),
);

export function getProgram(slug: ProgramSlug): AcademicProgram {
  const program = BY_SLUG.get(slug);
  if (!program) throw new Error(`Unknown programme slug: ${slug}`);
  return program;
}

/** Programmes an applicant holding `code` may apply to. */
export function programsForCertificate(code: CertificateCode): AcademicProgram[] {
  return ACADEMIC_PROGRAMS.filter((program) =>
    program.eligibleCertificates.includes(code),
  );
}

export function isEligible(slug: ProgramSlug, code: CertificateCode): boolean {
  return getProgram(slug).eligibleCertificates.includes(code);
}

/** `$4,600` in both locales — prices are never localised into other digits. */
export function formatProgramCost(usd: number): string {
  return `$${new Intl.NumberFormat("en-US").format(usd)}`;
}
