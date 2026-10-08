/**
 * One source for every college↔degree-level pair shown on the public site.
 *
 * Both directions — "which degrees does this college offer" (college page) and
 * "which colleges offer this degree" (degree page) — are derived from the same
 * rows by the same pure functions, so the two views can never disagree.
 *
 * Only the live `programs`/`faculties` rows are used; nothing is invented when
 * a pair is missing from the catalogue.
 */
import {
  DEGREE_LEVEL_TO_PROGRAM_LEVEL,
  FACULTY_CODE_TO_SLUG,
  type CollegeSlug,
  type ProgramLevel,
} from "@/lib/program-filters";

export type CatalogueRow = {
  id: string;
  name_ar: string;
  name_en: string;
  degree_level: string | null;
  faculties: { code: string | null } | null;
};

export type CatalogueProgram = {
  id: string;
  name_ar: string;
  name_en: string;
  degree_level: string | null;
  college: CollegeSlug;
  level: ProgramLevel;
};

export const CATALOGUE_LEVEL_ORDER: readonly ProgramLevel[] = [
  "undergraduate",
  "masters",
  "doctorate",
  "certificates",
];

/** Keeps only rows that map onto a public college, tagging college + level. */
export function normalizeCatalogue(rows: readonly CatalogueRow[]): CatalogueProgram[] {
  const out: CatalogueProgram[] = [];
  for (const row of rows) {
    const college = FACULTY_CODE_TO_SLUG[row.faculties?.code ?? ""];
    if (!college) continue;
    const level = DEGREE_LEVEL_TO_PROGRAM_LEVEL[row.degree_level ?? ""] ?? "certificates";
    out.push({
      id: row.id,
      name_ar: row.name_ar,
      name_en: row.name_en,
      degree_level: row.degree_level,
      college,
      level,
    });
  }
  return out;
}

/** Programmes of one college, grouped by degree level (college-page view). */
export function programsByLevelForCollege(
  programs: readonly CatalogueProgram[],
  college: CollegeSlug,
): Partial<Record<ProgramLevel, CatalogueProgram[]>> {
  const grouped: Partial<Record<ProgramLevel, CatalogueProgram[]>> = {};
  for (const p of programs) {
    if (p.college !== college) continue;
    (grouped[p.level] ??= []).push(p);
  }
  return grouped;
}

/** Colleges offering one degree level (degree-page view). */
export function collegesForLevel(
  programs: readonly CatalogueProgram[],
  level: ProgramLevel,
): CollegeSlug[] {
  const seen = new Set<CollegeSlug>();
  for (const p of programs) if (p.level === level) seen.add(p.college);
  return Array.from(seen);
}

/** Every distinct pair, used by the two-way consistency check. */
export function cataloguePairs(
  programs: readonly CatalogueProgram[],
): Array<{ college: CollegeSlug; level: ProgramLevel }> {
  const seen = new Map<string, { college: CollegeSlug; level: ProgramLevel }>();
  for (const p of programs)
    seen.set(`${p.college}|${p.level}`, { college: p.college, level: p.level });
  return Array.from(seen.values());
}
