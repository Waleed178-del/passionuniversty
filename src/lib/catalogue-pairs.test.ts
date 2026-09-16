import { describe, expect, it } from "vitest";
import {
  cataloguePairs,
  collegesForLevel,
  normalizeCatalogue,
  programsByLevelForCollege,
  type CatalogueRow,
} from "@/lib/catalogue-pairs";
import { COLLEGE_SLUGS, PROGRAM_LEVELS } from "@/lib/program-filters";

const rows: CatalogueRow[] = [
  { id: "1", name_ar: "أ", name_en: "A", degree_level: "bachelor", faculties: { code: "CCA" } },
  { id: "2", name_ar: "ب", name_en: "B", degree_level: "master", faculties: { code: "CCA" } },
  { id: "3", name_ar: "ج", name_en: "C", degree_level: "doctorate", faculties: { code: "CIBA" } },
  // Retired college: never surfaced publicly.
  { id: "4", name_ar: "د", name_en: "D", degree_level: "bachelor", faculties: { code: "THM" } },
  // Unmapped degree level falls back to "certificates" rather than vanishing.
  { id: "5", name_ar: "هـ", name_en: "E", degree_level: null, faculties: { code: "CDIS" } },
];

describe("public catalogue pairs", () => {
  it("drops rows from colleges that are not public", () => {
    const programs = normalizeCatalogue(rows);
    expect(programs.map((p) => p.id)).toEqual(["1", "2", "3", "5"]);
    expect(programs.every((p) => (COLLEGE_SLUGS as readonly string[]).includes(p.college))).toBe(
      true,
    );
    expect(programs.every((p) => (PROGRAM_LEVELS as readonly string[]).includes(p.level))).toBe(
      true,
    );
  });

  it("shows every pair on both the college side and the degree side", () => {
    const programs = normalizeCatalogue(rows);
    for (const pair of cataloguePairs(programs)) {
      // College page must list the level...
      const byLevel = programsByLevelForCollege(programs, pair.college);
      expect(byLevel[pair.level]?.length ?? 0).toBeGreaterThan(0);
      // ...and the degree page must list the college.
      expect(collegesForLevel(programs, pair.level)).toContain(pair.college);
    }
  });

  it("never lists a college for a level it has no programme at", () => {
    const programs = normalizeCatalogue(rows);
    for (const level of PROGRAM_LEVELS) {
      for (const college of collegesForLevel(programs, level)) {
        expect(programsByLevelForCollege(programs, college)[level]?.length ?? 0).toBeGreaterThan(0);
      }
      for (const college of COLLEGE_SLUGS) {
        const listed = collegesForLevel(programs, level).includes(college);
        const hasPrograms = (programsByLevelForCollege(programs, college)[level]?.length ?? 0) > 0;
        expect(listed).toBe(hasPrograms);
      }
    }
  });
});
