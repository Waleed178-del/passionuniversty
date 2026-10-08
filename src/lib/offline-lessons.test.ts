import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearOfflineCourses,
  isStale,
  listOfflineCourses,
  loadOfflineCourse,
  readableLessons,
  removeOfflineCourse,
  saveOfflineCourse,
} from "@/lib/offline-lessons";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  } as Storage;
}

function lesson(id: string, order: number, body: string | null) {
  return { id, order, title_ar: `درس ${id}`, title_en: `Lesson ${id}`, body };
}

describe("offline reading", () => {
  beforeAll(() => {
    (globalThis as { window?: unknown }).window = { localStorage: memoryStorage() };
  });

  beforeEach(() => {
    clearOfflineCourses();
  });

  it("keeps only written lessons, in reading order", () => {
    const rows = [
      lesson("b", 2, "second"),
      lesson("f", 3, null),
      lesson("a", 1, "first"),
      lesson("e", 4, "   "),
    ];
    expect(readableLessons(rows).map((l) => l.id)).toEqual(["a", "b"]);
  });

  it("saves, reads back and forgets a course", () => {
    saveOfflineCourse({
      courseId: "c1",
      courseLabel: "CS101 — Intro",
      savedAt: new Date().toISOString(),
      lessons: readableLessons([lesson("a", 1, "hello")]),
    });
    expect(loadOfflineCourse("c1")?.lessons).toHaveLength(1);
    expect(listOfflineCourses()).toHaveLength(1);
    removeOfflineCourse("c1");
    expect(loadOfflineCourse("c1")).toBeNull();
  });

  it("clears everything on sign out", () => {
    saveOfflineCourse({
      courseId: "c1",
      courseLabel: "A",
      savedAt: new Date().toISOString(),
      lessons: [],
    });
    saveOfflineCourse({
      courseId: "c2",
      courseLabel: "B",
      savedAt: new Date().toISOString(),
      lessons: [],
    });
    clearOfflineCourses();
    expect(listOfflineCourses()).toEqual([]);
  });

  it("treats an old or unreadable save date as stale", () => {
    const now = new Date("2026-05-10T00:00:00Z");
    expect(isStale("2026-05-09T00:00:00Z", now)).toBe(false);
    expect(isStale("2026-04-01T00:00:00Z", now)).toBe(true);
    expect(isStale("not a date", now)).toBe(true);
  });
});
