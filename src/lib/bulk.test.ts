import { describe, expect, it } from "vitest";
import {
  checkRow,
  CourseImportRow,
  csvCell,
  EnrollmentImportRow,
  IMPORT_HEADERS,
  importTemplate,
  missingHeaders,
  parseCsvGrid,
  rowsFromCsv,
  StudentImportRow,
  toCsv,
} from "@/lib/bulk";

describe("parseCsvGrid", () => {
  it("parses simple rows", () => {
    expect(parseCsvGrid("a,b\nc,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("handles CRLF and skips blank lines", () => {
    expect(parseCsvGrid("a,b\r\n\r\nc,d\r\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("handles quoted commas, quotes and newlines", () => {
    expect(parseCsvGrid('a,"b,1","he said ""hi""","x\ny"')).toEqual([
      ["a", "b,1", 'he said "hi"', "x\ny"],
    ]);
  });

  it("strips a UTF-8 BOM", () => {
    expect(parseCsvGrid("﻿a,b")).toEqual([["a", "b"]]);
  });
});

describe("rowsFromCsv", () => {
  it("maps records by header and trims cells", () => {
    const parsed = rowsFromCsv("email, name \n a@b.c , Jane ");
    expect(parsed.headers).toEqual(["email", "name"]);
    expect(parsed.records).toEqual([{ email: "a@b.c", name: "Jane" }]);
    expect(parsed.malformed).toEqual([]);
  });

  it("flags rows with the wrong cell count instead of shifting columns", () => {
    const parsed = rowsFromCsv("a,b\n1,2\n3\n4,5,6");
    expect(parsed.records).toEqual([{ a: "1", b: "2" }]);
    expect(parsed.malformed).toEqual([
      { line: 3, cells: 1 },
      { line: 4, cells: 3 },
    ]);
  });

  it("throws on an empty file", () => {
    expect(() => rowsFromCsv("")).toThrow("empty_file");
  });
});

describe("toCsv / csvCell", () => {
  it("quotes cells and neutralises spreadsheet formulas", () => {
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell("=SUM(A1)")).toBe("\"'=SUM(A1)\"");
    expect(csvCell(null)).toBe("");
    const csv = toCsv(["a", "b"], [["x", "=1+1"]]);
    expect(csv).toBe('a,b\r\n"x","\'=1+1"');
  });
});

describe("row schemas", () => {
  it("accepts a valid student row and drops empty optional cells", () => {
    const result = checkRow(StudentImportRow, {
      email: "jane@example.edu",
      full_name_en: "Jane Example",
      full_name_ar: "",
      student_number: "PIU-2026-0001",
      program_code: "BSC-SE",
      nationality: "",
      academic_stage: "",
      phone: "",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.full_name_ar).toBeUndefined();
      expect(result.value.email).toBe("jane@example.edu");
    }
  });

  it("rejects a bad email and bad student number charset", () => {
    const badEmail = checkRow(StudentImportRow, {
      email: "not-an-email",
      full_name_en: "Jane Example",
      student_number: "PIU-2026-0001",
      program_code: "BSC-SE",
    });
    expect(badEmail.ok).toBe(false);

    const badNumber = checkRow(StudentImportRow, {
      email: "jane@example.edu",
      full_name_en: "Jane Example",
      student_number: "PIU 2026/1",
      program_code: "BSC-SE",
    });
    expect(badNumber.ok).toBe(false);
  });

  it("coerces course credits and rejects non-integers out of range", () => {
    const ok = checkRow(CourseImportRow, {
      code: "SE-101",
      title_en: "Intro",
      title_ar: "مدخل",
      credits: "3",
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.value.credits).toBe(3);

    const bad = checkRow(CourseImportRow, {
      code: "SE-101",
      title_en: "Intro",
      title_ar: "مدخل",
      credits: "99",
    });
    expect(bad.ok).toBe(false);
  });

  it("parses the enrollment override flag", () => {
    const yes = checkRow(EnrollmentImportRow, {
      student_number: "PIU-2026-0001",
      course_code: "SE-101",
      term: "Fall 2026",
      override: "yes",
      override_reason: "registrar waiver",
    });
    expect(yes.ok).toBe(true);
    if (yes.ok) expect(yes.value.override).toBe(true);

    const blank = checkRow(EnrollmentImportRow, {
      student_number: "PIU-2026-0001",
      course_code: "SE-101",
      term: "Fall 2026",
      override: "",
    });
    expect(blank.ok).toBe(true);
    if (blank.ok) expect(blank.value.override).toBe(false);
  });
});

describe("templates", () => {
  it("round-trips: template headers match the entity schema and parse cleanly", () => {
    for (const entity of ["students", "courses", "enrollments"] as const) {
      const parsed = rowsFromCsv(importTemplate(entity));
      expect(parsed.headers).toEqual([...IMPORT_HEADERS[entity]]);
      expect(missingHeaders(entity, parsed.headers)).toEqual([]);
      expect(parsed.records).toHaveLength(1);
      expect(parsed.malformed).toEqual([]);
    }
  });

  it("template example rows pass their own validators", () => {
    const schemas = {
      students: StudentImportRow,
      courses: CourseImportRow,
      enrollments: EnrollmentImportRow,
    } as const;
    for (const entity of ["students", "courses", "enrollments"] as const) {
      const { records } = rowsFromCsv(importTemplate(entity));
      const result = checkRow(schemas[entity] as never, records[0]);
      expect(result.ok).toBe(true);
    }
  });
});
