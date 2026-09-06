/**
 * Guard for the data classification register (plan §0.1).
 *
 * Reads the generated schema types — the same snapshot the app compiles
 * against — and asserts:
 *
 *   1. no health / accommodation / medical column exists anywhere (the Phase 0
 *      audit item, now continuously enforced rather than done once);
 *   2. every column that trips a Restricted pattern is registered with its
 *      treatment, so a new identifier column cannot ship unclassified;
 *   3. the register has no stale entries pointing at columns that were dropped;
 *   4. no plaintext national-ID column came back after Phase 1.7.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CLASSIFIED_ELSEWHERE,
  CONFIDENTIAL,
  RESTRICTED,
  RESTRICTED_PATTERNS,
  classifyColumn,
} from "@/lib/data-classification";

const TYPES = readFileSync(
  join(process.cwd(), "src", "integrations", "supabase", "types.ts"),
  "utf8",
);

/** `table -> columns` from the generated `Row:` blocks of the public schema. */
function schemaColumns(source: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const table = /^ {6}([a-z0-9_]+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/gm;
  for (const match of source.matchAll(table)) {
    const columns = [...match[2]!.matchAll(/^ {10}([a-z0-9_]+)(\??):/gm)].map((m) => m[1]!);
    if (columns.length > 0) out.set(match[1]!, columns);
  }
  return out;
}

const SCHEMA = schemaColumns(TYPES);
const ALL: Array<[string, string]> = [...SCHEMA].flatMap(([t, cols]) =>
  cols.map((c) => [t, c] as [string, string]),
);

const HEALTH = /accommodat|medical|health|disabilit|allerg|diagnos|blood_type/i;

describe("data classification register", () => {
  it("parses the generated schema", () => {
    expect(SCHEMA.size).toBeGreaterThan(50);
  });

  it("has no health, accommodation or medical column anywhere", () => {
    const hits = ALL.filter(([, c]) => HEALTH.test(c)).map(([t, c]) => `${t}.${c}`);
    expect(hits).toEqual([]);
  });

  it("classifies every Restricted-pattern column with a stated treatment", () => {
    const unregistered = ALL.filter(
      ([t, c]) =>
        RESTRICTED_PATTERNS.some((p) => p.test(c)) &&
        !(`${t}.${c}` in RESTRICTED) &&
        !CLASSIFIED_ELSEWHERE.includes(`${t}.${c}` as never),
    ).map(([t, c]) => `${t}.${c}`);
    expect(unregistered).toEqual([]);
  });

  it("keeps no plaintext national-ID column", () => {
    const plaintext = ALL.filter(
      ([, c]) => /national_id/i.test(c) && !/_enc$|_hash$|_last4$|_keyver$|_version$/.test(c),
    ).map(([t, c]) => `${t}.${c}`);
    expect(plaintext).toEqual([]);
  });

  it("has no stale register entries", () => {
    const exists = new Set(ALL.map(([t, c]) => `${t}.${c}`));
    const stale = [...Object.keys(RESTRICTED), ...Object.keys(CONFIDENTIAL)].filter(
      (key) => !exists.has(key),
    );
    expect(stale).toEqual([]);
  });

  it("classifies known columns as expected", () => {
    expect(classifyColumn("students", "national_id_enc")).toBe("restricted");
    expect(classifyColumn("profiles", "phone")).toBe("confidential");
    expect(classifyColumn("buildings", "address")).toBe("internal");
    expect(classifyColumn("students", "student_number")).toBe("internal");
    // A hypothetical new column is caught by pattern, not by prior knowledge.
    expect(classifyColumn("students", "medical_notes")).toBe("restricted");
    expect(classifyColumn("students", "date_of_birth")).toBe("confidential");
  });
});
