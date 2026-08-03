import { describe, expect, it } from "vitest";
import {
  ABSENCE_THRESHOLD,
  computeAttendanceStats,
} from "@/lib/attendance-calc";

describe("computeAttendanceStats", () => {
  it("returns a neutral result with no records", () => {
    const s = computeAttendanceStats([]);
    expect(s.total).toBe(0);
    expect(s.attendanceRate).toBe(100);
    expect(s.absenceRate).toBe(0);
    expect(s.atRisk).toBe(false);
  });

  it("counts late as attended", () => {
    const s = computeAttendanceStats(["present", "late", "absent", "absent"]);
    expect(s.countable).toBe(4);
    expect(s.attendanceRate).toBe(50);
    expect(s.absenceRate).toBe(50);
  });

  it("excludes excused sessions from the rate", () => {
    const s = computeAttendanceStats(["present", "excused", "excused"]);
    expect(s.total).toBe(3);
    expect(s.countable).toBe(1);
    expect(s.attendanceRate).toBe(100);
    expect(s.atRisk).toBe(false);
  });

  it("flags a student above the absence threshold", () => {
    const s = computeAttendanceStats([
      "absent",
      "absent",
      "absent",
      "present",
      "present",
      "present",
      "present",
      "present",
      "present",
      "present",
    ]);
    expect(s.absenceRate).toBe(30);
    expect(ABSENCE_THRESHOLD).toBe(0.25);
    expect(s.atRisk).toBe(true);
  });

  it("does not flag a student exactly at the threshold", () => {
    const s = computeAttendanceStats(["absent", "present", "present", "present"]);
    expect(s.absenceRate).toBe(25);
    expect(s.atRisk).toBe(false);
  });

  it("accepts row objects as well as bare statuses", () => {
    const s = computeAttendanceStats([{ status: "present" }, { status: "absent" }]);
    expect(s.attendanceRate).toBe(50);
  });
});
