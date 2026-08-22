import { describe, it, expect } from "vitest";
import { countCompletedByStudent } from "@/lib/progress";

describe("countCompletedByStudent", () => {
  it("counts only completed rows per student", () => {
    const counts = countCompletedByStudent([
      { student_id: "a", state: "completed" },
      { student_id: "a", state: "in_progress" },
      { student_id: "a", state: "completed" },
      { student_id: "b", state: "not_started" },
      { student_id: "b", state: "completed" },
    ]);
    expect(counts.get("a")).toBe(2);
    expect(counts.get("b")).toBe(1);
  });

  it("returns an empty map for no rows", () => {
    expect(countCompletedByStudent([]).size).toBe(0);
  });

  it("omits students with no completed lessons", () => {
    const counts = countCompletedByStudent([
      { student_id: "a", state: "in_progress" },
      { student_id: "a", state: "not_started" },
    ]);
    expect(counts.has("a")).toBe(false);
  });
});
