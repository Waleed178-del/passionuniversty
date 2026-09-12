import { describe, expect, it } from "vitest";
import { formatCourseLabel } from "./CourseGate";
import type { CourseLite } from "@/lib/lms";

const course = (over: Partial<CourseLite> = {}): CourseLite => ({
  id: "c1",
  code: "CS101",
  title_ar: "برمجة",
  title_en: "Programming",
  ...over,
});

describe("shared course label", () => {
  it("renders CODE — Title", () => {
    expect(formatCourseLabel(course(), "Programming")).toBe("CS101 — Programming");
  });

  it("falls back to the title when a course has no code", () => {
    expect(formatCourseLabel(course({ code: "" }), "Programming")).toBe("Programming");
  });
});
