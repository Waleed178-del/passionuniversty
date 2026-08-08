/**
 * Timetable math: the single source of truth for whether a weekly meeting can
 * be placed, and for how heavily a room is used.
 *
 * Two meetings collide only when they share a weekday, their clock times
 * overlap, AND their week ranges overlap — a Monday 9:00 lecture in weeks 1-7
 * does not collide with a Monday 9:00 lab in weeks 8-14. Times are compared in
 * minutes since midnight so "09:00" and "09:00:00" behave identically.
 */

export const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export type Meeting = {
  id: string;
  offeringId: string;
  courseId: string | null;
  roomId: string | null;
  instructorIds: string[];
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  weeksStart: number;
  weeksEnd: number;
};

export type MeetingDraft = Omit<Meeting, "id"> & { id?: string };

export type ConflictKind = "room" | "instructor" | "offering" | "capacity";

export type Conflict = {
  kind: ConflictKind;
  /** The meeting already on the timetable, when the clash is against one. */
  with?: Meeting;
  detail?: string;
};

/** Minutes since midnight for "HH:MM" or "HH:MM:SS". Invalid input gives NaN. */
export function toMinutes(time: string): number {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
  if (!match) return Number.NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return Number.NaN;
  return hours * 60 + minutes;
}

/** Duration in minutes, or NaN when either end is unparseable. */
export function durationMinutes(start: string, end: string): number {
  return toMinutes(end) - toMinutes(start);
}

export function isValidRange(start: string, end: string): boolean {
  const duration = durationMinutes(start, end);
  return Number.isFinite(duration) && duration > 0;
}

/** Half-open overlap: a meeting ending at 10:00 frees the room at 10:00. */
function timesOverlap(a: Meeting | MeetingDraft, b: Meeting | MeetingDraft): boolean {
  return (
    toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime)
  );
}

function weeksOverlap(a: Meeting | MeetingDraft, b: Meeting | MeetingDraft): boolean {
  return a.weeksStart <= b.weeksEnd && b.weeksStart <= a.weeksEnd;
}

export function meetingsCollide(a: Meeting | MeetingDraft, b: Meeting | MeetingDraft): boolean {
  return a.dayOfWeek === b.dayOfWeek && timesOverlap(a, b) && weeksOverlap(a, b);
}

/**
 * Every reason `draft` cannot be placed against `existing`. Editing a meeting
 * never conflicts with itself, so the row being edited is skipped by id.
 */
export function detectConflicts(
  draft: MeetingDraft,
  existing: Meeting[],
  options?: { roomCapacity?: number | null; offeringCapacity?: number | null },
): Conflict[] {
  const conflicts: Conflict[] = [];

  const roomCapacity = options?.roomCapacity ?? null;
  const offeringCapacity = options?.offeringCapacity ?? null;
  if (
    draft.roomId &&
    roomCapacity != null &&
    offeringCapacity != null &&
    offeringCapacity > roomCapacity
  ) {
    conflicts.push({
      kind: "capacity",
      detail: `${offeringCapacity} > ${roomCapacity}`,
    });
  }

  for (const other of existing) {
    if (draft.id && other.id === draft.id) continue;
    if (!meetingsCollide(draft, other)) continue;

    if (draft.roomId && other.roomId === draft.roomId) {
      conflicts.push({ kind: "room", with: other });
    }
    const sharedInstructor = draft.instructorIds.find((id) => other.instructorIds.includes(id));
    if (sharedInstructor) {
      conflicts.push({ kind: "instructor", with: other });
    }
    if (other.offeringId === draft.offeringId) {
      conflicts.push({ kind: "offering", with: other });
    }
  }

  return conflicts;
}

export type RoomUtilization = {
  roomId: string;
  meetings: number;
  /** Scheduled contact minutes per week, week ranges ignored. */
  weeklyMinutes: number;
  /** Share of the bookable window that is booked, 0-100. */
  percent: number;
};

/**
 * Utilization against a bookable window — by default 08:00-18:00, five days a
 * week. `percent` is clamped to 100 so an over-booked room reads as full rather
 * than impossible.
 */
export function roomUtilization(
  roomId: string,
  meetings: Meeting[],
  window?: { start?: string; end?: string; days?: number },
): RoomUtilization {
  const start = window?.start ?? "08:00";
  const end = window?.end ?? "18:00";
  const days = window?.days ?? 5;
  const capacityMinutes = Math.max(0, durationMinutes(start, end)) * days;

  const own = meetings.filter((m) => m.roomId === roomId);
  const weeklyMinutes = own.reduce(
    (acc, m) => acc + Math.max(0, durationMinutes(m.startTime, m.endTime)),
    0,
  );

  return {
    roomId,
    meetings: own.length,
    weeklyMinutes,
    percent: capacityMinutes === 0 ? 0 : Math.min(100, (weeklyMinutes / capacityMinutes) * 100),
  };
}

/** Meetings grouped by weekday, each day sorted by start time. */
export function groupByDay(meetings: Meeting[]): Record<number, Meeting[]> {
  const grouped: Record<number, Meeting[]> = {};
  for (const day of WEEK_DAYS) grouped[day] = [];
  for (const meeting of meetings) {
    if (!grouped[meeting.dayOfWeek]) grouped[meeting.dayOfWeek] = [];
    grouped[meeting.dayOfWeek].push(meeting);
  }
  for (const day of Object.keys(grouped)) {
    grouped[Number(day)].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
  }
  return grouped;
}

export function formatTime(time: string): string {
  const minutes = toMinutes(time);
  if (!Number.isFinite(minutes)) return time;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}
