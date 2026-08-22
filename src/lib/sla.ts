/**
 * SLA state computation for service requests. Pure and client-safe so the
 * staff queue, badges and filters all agree on what "due soon" means.
 */

export type SlaState = "on_track" | "due_soon" | "overdue";

/** A request within this window of its deadline counts as "due soon". */
export const DUE_SOON_MS = 48 * 3_600_000;

const TERMINAL_STATUSES = new Set(["approved", "rejected", "closed"]);

/**
 * Returns null for terminal requests or missing deadlines — there is nothing
 * to breach once a request is decided.
 */
export function slaState(
  dueAt: string | null | undefined,
  status: string,
  now: number = Date.now(),
): SlaState | null {
  if (!dueAt || TERMINAL_STATUSES.has(status)) return null;
  const due = new Date(dueAt).getTime();
  if (Number.isNaN(due)) return null;
  if (due < now) return "overdue";
  return due - now <= DUE_SOON_MS ? "due_soon" : "on_track";
}

/** PostgREST filter bounds for server-side SLA filtering of the staff queue. */
export function slaFilterBounds(
  filter: "due_soon" | "overdue",
  now: number = Date.now(),
): { from: string; to: string } {
  const nowIso = new Date(now).toISOString();
  return filter === "overdue"
    ? { from: "", to: nowIso }
    : { from: nowIso, to: new Date(now + DUE_SOON_MS).toISOString() };
}
