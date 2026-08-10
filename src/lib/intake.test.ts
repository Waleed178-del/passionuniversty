import { describe, expect, it } from "vitest";
import { checkIntakeFile, checkIntakeManifest, ruleFor } from "@/lib/intake-files";
import { InstructorApplicationSchema, normalizeNationalId } from "@/lib/intake.schemas";

const pdf = (size = 1024) => ({ name: "doc.pdf", type: "application/pdf", size });

describe("intake file rules", () => {
  it("rejects a disallowed MIME type", () => {
    expect(
      checkIntakeFile("national_id_scan", {
        name: "a.exe",
        type: "application/x-msdownload",
        size: 10,
      }),
    ).toBe("type_not_allowed");
  });

  it("rejects a mismatched extension even with an allowed MIME", () => {
    expect(
      checkIntakeFile("national_id_scan", { name: "a.exe", type: "application/pdf", size: 10 }),
    ).toBe("extension_not_allowed");
  });

  it("enforces the per-category size ceiling", () => {
    expect(checkIntakeFile("national_id_scan", pdf(ruleFor("national_id_scan").maxBytes + 1))).toBe(
      "too_large",
    );
  });

  it("requires at least one academic certificate", () => {
    expect(checkIntakeManifest("academic_certificate", [])).toBe("required");
  });

  it("caps multi-file categories", () => {
    const files = Array.from({ length: 6 }, (_, i) => ({
      originalFilename: `c${i}.pdf`,
      mimeType: "application/pdf",
      sizeBytes: 1024,
      storageRef: `private-docs::x/${i}.pdf`,
    }));
    expect(checkIntakeManifest("academic_certificate", files)).toBe("too_many");
  });

  it("treats optional categories as satisfied when empty", () => {
    expect(checkIntakeManifest("experience_certificate", [])).toBeNull();
  });
});

describe("national id normalization", () => {
  it("strips separators and upper-cases", () => {
    expect(normalizeNationalId("ab-12 34")).toBe("AB1234");
  });
});

describe("instructor application schema", () => {
  const base = {
    fullName: "Sara Haddad",
    phone: "+963 991 234 567",
    email: "sara@example.com",
    nationalId: "SY-1234567",
    competencies: ["software_engineering"],
    files: {
      profile_photo: [
        {
          originalFilename: "p.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 2048,
          storageRef: "private-docs::i/p.jpg",
        },
      ],
      national_id_scan: [
        {
          originalFilename: "id.pdf",
          mimeType: "application/pdf",
          sizeBytes: 2048,
          storageRef: "private-docs::i/id.pdf",
        },
      ],
      academic_certificate: [
        {
          originalFilename: "c.pdf",
          mimeType: "application/pdf",
          sizeBytes: 2048,
          storageRef: "private-docs::i/c.pdf",
        },
      ],
      experience_certificate: [],
      resume: [],
    },
  };

  it("accepts a complete payload", () => {
    expect(InstructorApplicationSchema.safeParse(base).success).toBe(true);
  });

  it("rejects an empty competency list", () => {
    expect(InstructorApplicationSchema.safeParse({ ...base, competencies: [] }).success).toBe(
      false,
    );
  });

  it("rejects a malformed phone number", () => {
    expect(InstructorApplicationSchema.safeParse({ ...base, phone: "abc" }).success).toBe(false);
  });
});
