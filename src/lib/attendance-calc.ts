/**
 * Attendance arithmetic — the single source of truth.
 *
 * Both the roll-call screen and the reports read their percentages from here so
 * a student never sees two different attendance rates for the same course.
 * `late` counts as attended (the student was there); `excused` is removed from
 * the denominator entirely, because an excused absence is not a missed class.
 */

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  "present",
  "absent",
  "late",
  "excused",
];

/** Absence rate above this share of countable sessions puts a student at risk. */
export const ABSENCE_THRESHOLD = 0.25;

export type AttendanceStats = {
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** Sessions that count toward the rate (everything but excused). */
  countable: number;
  /** 0-100, attended share of countable sessions. 100 when nothing counts yet. */
  attendanceRate: number;
  /** 0-100, absent share of countable sessions. */
  absenceRate: number;
  atRisk: boolean;
};

export function computeAttendanceStats(
  statuses: readonly { status: string }[] | readonly string[],
): AttendanceStats {
  let present = 0;
  let late = 0;
  let absent = 0;
  let excused = 0;

  for (const entry of statuses) {
    const status = typeof entry === "string" ? entry : entry.status;
    if (status === "present") present += 1;
    else if (status === "late") late += 1;
    else if (status === "absent") absent += 1;
    else if (status === "excused") excused += 1;
  }

  const total = present + late + absent + excused;
  const countable = present + late + absent;
  const attended = present + late;
  const attendanceRate = countable === 0 ? 100 : round2((attended / countable) * 100);
  const absenceRate = countable === 0 ? 0 : round2((absent / countable) * 100);

  return {
    total,
    present,
    late,
    absent,
    excused,
    countable,
    attendanceRate,
    absenceRate,
    atRisk: countable > 0 && absent / countable > ABSENCE_THRESHOLD,
  };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}
