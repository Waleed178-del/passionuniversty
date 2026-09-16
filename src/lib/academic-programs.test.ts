import { describe, expect, it } from "vitest";
import ar from "@/i18n/ar.json";
import en from "@/i18n/en.json";
import {
  ACADEMIC_PROGRAMS,
  CERTIFICATE_CODES,
  PROGRAM_SLUGS,
  formatProgramCost,
  getProgram,
  isEligible,
  programsForCertificate,
} from "./academic-programs";

function lookup(catalog: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, key) =>
        node && typeof node === "object"
          ? (node as Record<string, unknown>)[key]
          : undefined,
      catalog,
    );
}

describe("academic programme catalogue", () => {
  it("holds exactly the seven approved programmes", () => {
    expect(ACADEMIC_PROGRAMS).toHaveLength(7);
    expect(ACADEMIC_PROGRAMS.map((p) => p.slug)).toEqual([...PROGRAM_SLUGS]);
  });

  it("formats every cost with grouped Latin digits", () => {
    expect(formatProgramCost(1000)).toBe("$1,000");
    expect(formatProgramCost(4600)).toBe("$4,600");
    expect(formatProgramCost(4400)).toBe("$4,400");
    expect(formatProgramCost(5400)).toBe("$5,400");
    expect(formatProgramCost(6400)).toBe("$6,400");
    expect(formatProgramCost(4000)).toBe("$4,000");
  });

  it("keeps the honorary doctorate off the study ladder", () => {
    const honorary = getProgram("honorary-doctorate");
    expect(honorary.level).toBeNull();
    expect(honorary.durationKey).toBeNull();
    expect(honorary.credits).toBeNull();
    expect(honorary.eligibleCertificates).toHaveLength(0);
    expect(honorary.requiresFacultySelection).toBe(false);
  });

  it("labels credits with the unit they are counted in", () => {
    expect(getProgram("bachelor").credits).toEqual({ value: 132, unit: "total" });
    expect(getProgram("master-academic").credits?.unit).toBe("perSemester");
  });

  it("routes every programme to an existing public path", () => {
    for (const program of ACADEMIC_PROGRAMS) {
      expect(program.route.startsWith("/degrees")).toBe(true);
    }
  });

  it("maps certificates to eligible programmes in both directions", () => {
    expect(programsForCertificate("basic_education_9").map((p) => p.slug)).toEqual([
      "preparatory-diploma",
    ]);
    expect(isEligible("bachelor", "general_secondary")).toBe(true);
    expect(isEligible("bachelor", "basic_education_9")).toBe(false);
    for (const program of ACADEMIC_PROGRAMS) {
      for (const code of program.eligibleCertificates) {
        expect(CERTIFICATE_CODES).toContain(code);
      }
    }
  });

  it("has Arabic and English copy for every programme and certificate", () => {
    for (const program of ACADEMIC_PROGRAMS) {
      for (const key of [program.titleKey, program.requirementKey, program.durationKey]) {
        if (!key) continue;
        expect(typeof lookup(ar, key), `ar ${key}`).toBe("string");
        expect(typeof lookup(en, key), `en ${key}`).toBe("string");
      }
    }
    for (const code of CERTIFICATE_CODES) {
      const key = `academicPrograms.certificates.${code}`;
      expect(typeof lookup(ar, key), `ar ${key}`).toBe("string");
      expect(typeof lookup(en, key), `en ${key}`).toBe("string");
    }
  });
});
