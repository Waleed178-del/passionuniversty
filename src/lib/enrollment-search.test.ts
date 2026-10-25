import { describe, expect, it } from "vitest";
import { cleanStudentSearch } from "./enrollment-search";

describe("student search", () => {
  it("preserves Arabic names and university numbers", () => {
    expect(cleanStudentSearch("  نسرين محمد  ")).toBe("نسرين محمد");
    expect(cleanStudentSearch("2026-TEST-001")).toBe("2026-TEST-001");
  });
  it("cannot inject PostgREST filter syntax", () => {
    expect(cleanStudentSearch("%,(id.eq.1)")).toBe("   id.eq.1 ");
  });
});
