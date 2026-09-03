import { describe, expect, it } from "vitest";

import { classifySubject, decideIdentifierErasure } from "@/lib/gdpr-retention";

describe("retention classification", () => {
  it("treats a rejected applicant as appeal-window retention", () => {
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

describe("identifier erasure decision", () => {
  it("erases immediately when nothing is retained", () => {
    const d = decideIdentifierErasure({ state: "no_record", referenceDate: "2020-01-01" });
    expect(d.identifier).toBe("erase");
  });

  it("refuses with a date while an enrolled record is inside retention", () => {
    const d = decideIdentifierErasure({
      state: "enrolled",
      referenceDate: "2026-01-01",
      now: new Date("2026-09-03T00:00:00Z"),
    });
    expect(d.identifier).toBe("retain");
    expect(d.retainedUntil).toBe("2036-01-01");
    expect(d.basis).toContain("degree");
  });

  it("allows erasure once the appeal window has elapsed", () => {
    const d = decideIdentifierErasure({
      state: "applicant_rejected",
      referenceDate: "2024-01-01",
      now: new Date("2026-09-03T00:00:00Z"),
    });
    expect(d.identifier).toBe("erase");
  });

  it("erases when the reference date is unusable rather than retaining forever", () => {
    const d = decideIdentifierErasure({ state: "graduated", referenceDate: "not-a-date" });
    expect(d.identifier).toBe("erase");
  });
});
