import { describe, expect, it } from "vitest";

import {
  RETENTION_MATRIX,
  TRANSCRIPT_REFUSAL,
  classifySubject,
  decideIdentifierErasure,
} from "@/lib/gdpr-retention";

describe("retention classification", () => {
  it("treats a rejected applicant as admissions-file retention", () => {
    expect(classifySubject({ hasStudentRecord: true, admissionStatus: "rejected" })).toBe(
      "applicant_rejected",
    );
  });

  it("treats a pending applicant with enrollments as enrolled", () => {
    expect(
      classifySubject({
        hasStudentRecord: true,
        admissionStatus: "submitted",
        hasEnrollments: true,
      }),
    ).toBe("enrolled");
  });

  it("has no record to retain without a student row", () => {
    expect(classifySubject({ hasStudentRecord: false })).toBe("no_record");
  });
});

describe("authoritative retention periods", () => {
  it("keeps admissions files for five years, not one", () => {
    expect(RETENTION_MATRIX.applicant_rejected.identifierYears).toBe(5);
    expect(RETENTION_MATRIX.applicant_withdrawn.identifierYears).toBe(5);
  });

  it("keeps enrolled, graduate-supporting and dismissal records for six years", () => {
    expect(RETENTION_MATRIX.enrolled.identifierYears).toBe(6);
    expect(RETENTION_MATRIX.graduated.identifierYears).toBe(6);
    expect(RETENTION_MATRIX.dismissed.identifierYears).toBe(6);
  });
});

describe("identifier erasure decision", () => {
  it("erases immediately when nothing is retained", () => {
    const d = decideIdentifierErasure({ state: "no_record", referenceDate: "2020-01-01" });
    expect(d.identifier).toBe("erase");
  });

  it("refuses with a date and the required wording while inside retention", () => {
    const d = decideIdentifierErasure({
      state: "enrolled",
      referenceDate: "2026-01-01",
      now: new Date("2026-09-06T00:00:00Z"),
    });
    expect(d.identifier).toBe("retain");
    expect(d.retainedUntil).toBe("2032-01-01");
    expect(d.message).toContain("cannot be completed");
    expect(d.message).toContain("2032-01-01");
    expect(d.message).toContain("Data Protection Office");
  });

  it("still refuses a rejected applicant two years after the decision", () => {
    const d = decideIdentifierErasure({
      state: "applicant_rejected",
      referenceDate: "2024-01-01",
      now: new Date("2026-09-06T00:00:00Z"),
    });
    expect(d.identifier).toBe("retain");
    expect(d.retainedUntil).toBe("2029-01-01");
  });

  it("allows erasure once the five-year admissions window has elapsed", () => {
    const d = decideIdentifierErasure({
      state: "applicant_rejected",
      referenceDate: "2019-01-01",
      now: new Date("2026-09-06T00:00:00Z"),
    });
    expect(d.identifier).toBe("erase");
  });

  it("refuses on an open legal hold regardless of the clock", () => {
    const d = decideIdentifierErasure({
      state: "no_record",
      referenceDate: "2000-01-01",
      holds: [{ kind: "litigation", reason: "case 2026/114" }],
    });
    expect(d.identifier).toBe("retain");
    expect(d.hold?.kind).toBe("litigation");
    expect(d.message).toContain("litigation");
  });

  it("marks a graduate's transcript as permanently retained", () => {
    const d = decideIdentifierErasure({
      state: "graduated",
      referenceDate: "2000-01-01",
      now: new Date("2026-09-06T00:00:00Z"),
    });
    expect(d.identifier).toBe("erase");
    expect(d.transcriptPermanent).toBe(true);
    expect(TRANSCRIPT_REFUSAL).toContain("permanently");
  });

  it("erases when the reference date is unusable rather than retaining forever", () => {
    const d = decideIdentifierErasure({ state: "graduated", referenceDate: "not-a-date" });
    expect(d.identifier).toBe("erase");
  });
});
