/**
 * Offline reading for course material.
 *
 * Only written lesson text is kept, in this browser, for the courses the reader
 * explicitly saved. Files and videos are never copied — they stay behind the
 * same permission checks as always. Everything saved here is cleared on sign
 * out, so a shared computer keeps nothing.
 */
export const OFFLINE_STORE_PREFIX = "piu.offline.course.";
/** A saved course older than this is treated as stale and refetched when online. */
export const OFFLINE_STALE_MS = 7 * 24 * 60 * 60 * 1000;

export type OfflineLesson = {
  id: string;
  order: number;
  title_ar: string;
  title_en: string | null;
  body: string | null;
};

export type OfflineCourse = {
  courseId: string;
  courseLabel: string;
  savedAt: string;
  lessons: OfflineLesson[];
};

/** Text lessons only — a file or video cannot be read without the network. */
export function readableLessons<
  T extends {
    id: string;
    order: number;
    title_ar: string;
    title_en: string | null;
    body: string | null;
  },
>(rows: readonly T[]): OfflineLesson[] {
  return rows
    .filter((r) => (r.body ?? "").trim().length > 0)
    .map((r) => ({
      id: r.id,
      order: r.order,
      title_ar: r.title_ar,
      title_en: r.title_en,
      body: r.body,
    }))
    .sort((a, b) => a.order - b.order);
}

export function isStale(savedAt: string, now: Date = new Date()): boolean {
  const saved = new Date(savedAt).getTime();
  if (!Number.isFinite(saved)) return true;
  return now.getTime() - saved > OFFLINE_STALE_MS;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function saveOfflineCourse(course: OfflineCourse): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(OFFLINE_STORE_PREFIX + course.courseId, JSON.stringify(course));
  } catch {
    // A full or blocked store simply means offline reading is unavailable.
  }
}

export function loadOfflineCourse(courseId: string): OfflineCourse | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(OFFLINE_STORE_PREFIX + courseId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineCourse;
    return Array.isArray(parsed.lessons) ? parsed : null;
  } catch {
    return null;
  }
}

export function listOfflineCourses(): OfflineCourse[] {
  const store = storage();
  if (!store) return [];
  const out: OfflineCourse[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (!key || !key.startsWith(OFFLINE_STORE_PREFIX)) continue;
    try {
      const parsed = JSON.parse(store.getItem(key) ?? "null") as OfflineCourse | null;
      if (parsed && Array.isArray(parsed.lessons)) out.push(parsed);
    } catch {
      // Ignore an unreadable entry rather than losing the rest.
    }
  }
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function removeOfflineCourse(courseId: string): void {
  storage()?.removeItem(OFFLINE_STORE_PREFIX + courseId);
}

/** Called on sign out — nothing readable may survive the session. */
export function clearOfflineCourses(): void {
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key?.startsWith(OFFLINE_STORE_PREFIX)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
}
