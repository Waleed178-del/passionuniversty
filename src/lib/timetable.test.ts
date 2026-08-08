import { describe, expect, it } from "vitest";
import {
  detectConflicts,
  durationMinutes,
  formatTime,
  groupByDay,
  isValidRange,
  meetingsCollide,
  roomUtilization,
  toMinutes,
  type Meeting,
} from "./timetable";

function meeting(over: Partial<Meeting> = {}): Meeting {
  return {
    id: over.id ?? "m1",
    offeringId: over.offeringId ?? "off-1",
    courseId: over.courseId ?? "course-1",
    roomId: over.roomId ?? "room-1",
    instructorIds: over.instructorIds ?? ["teacher-1"],
    dayOfWeek: over.dayOfWeek ?? 1,
    startTime: over.startTime ?? "09:00",
    endTime: over.endTime ?? "10:30",
    weeksStart: over.weeksStart ?? 1,
    weeksEnd: over.weeksEnd ?? 14,
  };
}

describe("time parsing", () => {
  it("accepts HH:MM and HH:MM:SS identically", () => {
    expect(toMinutes("09:00")).toBe(540);
    expect(toMinutes("09:00:00")).toBe(540);
  });

  it("rejects nonsense times", () => {
    expect(Number.isNaN(toMinutes("25:00"))).toBe(true);
    expect(Number.isNaN(toMinutes("9h"))).toBe(true);
  });

  it("computes duration and rejects non-positive ranges", () => {
    expect(durationMinutes("09:00", "10:30")).toBe(90);
    expect(isValidRange("09:00", "10:30")).toBe(true);
    expect(isValidRange("10:30", "09:00")).toBe(false);
    expect(isValidRange("09:00", "09:00")).toBe(false);
  });

  it("normalizes display time", () => {
    expect(formatTime("9:05:00")).toBe("09:05");
    expect(formatTime("not a time")).toBe("not a time");
  });
});

describe("meetingsCollide", () => {
  it("treats an end time as freeing the slot", () => {
    expect(
      meetingsCollide(
        meeting({ startTime: "09:00", endTime: "10:00" }),
        meeting({ startTime: "10:00", endTime: "11:00" }),
      ),
    ).toBe(false);
  });

  it("collides on partial overlap of the same weekday", () => {
    expect(
      meetingsCollide(
        meeting({ startTime: "09:00", endTime: "10:00" }),
        meeting({ startTime: "09:30", endTime: "11:00" }),
      ),
    ).toBe(true);
  });

  it("ignores a different weekday", () => {
    expect(meetingsCollide(meeting({ dayOfWeek: 1 }), meeting({ dayOfWeek: 2 }))).toBe(false);
  });

  it("ignores disjoint week ranges at the same hour", () => {
    expect(
      meetingsCollide(
        meeting({ weeksStart: 1, weeksEnd: 7 }),
        meeting({ weeksStart: 8, weeksEnd: 14 }),
      ),
    ).toBe(false);
  });
});

describe("detectConflicts", () => {
  it("passes a clean slot", () => {
    expect(detectConflicts(meeting({ id: undefined }), [])).toEqual([]);
  });

  it("flags a double-booked room", () => {
    const conflicts = detectConflicts(
      { ...meeting({ id: undefined }), offeringId: "off-2", instructorIds: ["teacher-2"] },
      [meeting({ id: "existing" })],
    );
    expect(conflicts.map((c) => c.kind)).toEqual(["room"]);
    expect(conflicts[0].with?.id).toBe("existing");
  });

  it("flags an instructor booked elsewhere at the same hour", () => {
    const conflicts = detectConflicts(
      { ...meeting({ id: undefined }), offeringId: "off-2", roomId: "room-9" },
      [meeting({ id: "existing" })],
    );
    expect(conflicts.map((c) => c.kind)).toEqual(["instructor"]);
  });

  it("flags a section that already meets in that slot", () => {
    const conflicts = detectConflicts(
      { ...meeting({ id: undefined }), roomId: "room-9", instructorIds: ["teacher-2"] },
      [meeting({ id: "existing" })],
    );
    expect(conflicts.map((c) => c.kind)).toEqual(["offering"]);
  });

  it("never conflicts with the row being edited", () => {
    expect(detectConflicts(meeting({ id: "m1" }), [meeting({ id: "m1" })])).toEqual([]);
  });

  it("flags a section larger than the room", () => {
    const conflicts = detectConflicts(meeting({ id: undefined }), [], {
      roomCapacity: 20,
      offeringCapacity: 35,
    });
    expect(conflicts.map((c) => c.kind)).toEqual(["capacity"]);
  });

  it("allows a section that exactly fills the room", () => {
    expect(
      detectConflicts(meeting({ id: undefined }), [], { roomCapacity: 30, offeringCapacity: 30 }),
    ).toEqual([]);
  });
});

describe("roomUtilization", () => {
  it("measures booked share of the bookable window", () => {
    // 10 hours x 5 days = 3000 minutes; 300 booked minutes = 10%.
    const meetings = [
      meeting({ id: "a", startTime: "09:00", endTime: "11:30" }),
      meeting({ id: "b", dayOfWeek: 3, startTime: "09:00", endTime: "11:30" }),
      meeting({ id: "c", roomId: "other-room", startTime: "09:00", endTime: "17:00" }),
    ];
    const usage = roomUtilization("room-1", meetings);
    expect(usage.meetings).toBe(2);
    expect(usage.weeklyMinutes).toBe(300);
    expect(usage.percent).toBeCloseTo(10);
  });

  it("clamps an over-booked room to 100%", () => {
    const usage = roomUtilization("room-1", [meeting({ startTime: "08:00", endTime: "18:00" })], {
      days: 1,
      start: "08:00",
      end: "12:00",
    });
    expect(usage.percent).toBe(100);
  });

  it("reports zero for an empty room", () => {
    expect(roomUtilization("room-1", []).percent).toBe(0);
  });
});

describe("groupByDay", () => {
  it("buckets every weekday and sorts by start time", () => {
    const grouped = groupByDay([
      meeting({ id: "late", startTime: "14:00", endTime: "15:00" }),
      meeting({ id: "early", startTime: "08:00", endTime: "09:00" }),
    ]);
    expect(Object.keys(grouped)).toHaveLength(7);
    expect(grouped[1].map((m) => m.id)).toEqual(["early", "late"]);
    expect(grouped[5]).toEqual([]);
  });
});
