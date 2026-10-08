/**
 * Pure, testable rules for realtime subscriptions.
 *
 * Realtime security in this app rests on two invariants:
 *  1. Only `postgres_changes` is used, on non-private channels with broadcast and
 *     presence disabled, so no client-authored payload can be fanned out.
 *  2. Every delivered row must be one the subscriber can already read through
 *     table RLS — so a payload for a row outside the subscriber's scope is
 *     dropped and reported instead of handed to the UI.
 *
 * Keep in sync with `src/lib/realtime.ts` and the RLS policies of the tables
 * listed in REALTIME_TABLES.
 */

/** Tables the app is allowed to subscribe to (all are RLS-protected). */
export const REALTIME_TABLES = [
  "notifications",
  "messages",
  "conversation_participants",
  "requests",
  "approval_requests",
  "enrollments",
  "grades",
  "class_sessions",
  "assignments",
  "attendance_records",
  "course_content",
  "exams",
  "request_history",
  "calendar_events",
  "support_ticket_messages",
  "support_tickets",
  "preference_submissions",
  // Financial tables (invoices, payment_records) are intentionally NOT here:
  // they are removed from the realtime publication so change events can never
  // leak to subscribers if a helper function is weakened.
] as const;

export type RealtimeTable = (typeof REALTIME_TABLES)[number];

export type ChannelConfig = {
  broadcast?: { self?: boolean; ack?: boolean };
  presence?: { key?: string };
  private?: boolean;
};

export type SubscriptionRequest = {
  table: string;
  schema?: string;
  event?: string;
  config?: ChannelConfig;
};

export type SubscriptionDenyReason =
  | "table_not_allowed"
  | "schema_not_allowed"
  | "broadcast_not_allowed"
  | "presence_not_allowed"
  | "private_channel_not_allowed";

export type SubscriptionDecision =
  | { allowed: true }
  | { allowed: false; reason: SubscriptionDenyReason };

export function evaluateSubscription(req: SubscriptionRequest): SubscriptionDecision {
  if ((req.schema ?? "public") !== "public")
    return { allowed: false, reason: "schema_not_allowed" };
  if (!(REALTIME_TABLES as readonly string[]).includes(req.table)) {
    return { allowed: false, reason: "table_not_allowed" };
  }
  const config = req.config;
  if (config?.broadcast && (config.broadcast.self || config.broadcast.ack)) {
    return { allowed: false, reason: "broadcast_not_allowed" };
  }
  if (config?.presence && config.presence.key !== "") {
    return { allowed: false, reason: "presence_not_allowed" };
  }
  if (config?.private) return { allowed: false, reason: "private_channel_not_allowed" };
  return { allowed: true };
}

export type RealtimeViewer = {
  userId: string | null;
  /** Conversation ids the viewer participates in. */
  conversationIds?: readonly string[];
  /** Student ids the viewer owns or supervises. */
  studentIds?: readonly string[];
  isStaff?: boolean;
};

export type ChangePayload = {
  table: string;
  eventType?: "INSERT" | "UPDATE" | "DELETE";
  new?: Record<string, unknown> | null;
  old?: Record<string, unknown> | null;
};

/**
 * Second line of defence: is this change row actually readable by the viewer?
 * A payload that fails is dropped (and reported), never rendered.
 */
export function isPayloadAuthorized(viewer: RealtimeViewer, payload: ChangePayload): boolean {
  if (!viewer.userId) return false;
  const row = (payload.new ?? payload.old ?? {}) as Record<string, unknown>;
  if (viewer.isStaff) return true;

  const userId = row["user_id"] ?? row["recipient_id"];
  if (typeof userId === "string") return userId === viewer.userId;

  const conversationId = row["conversation_id"];
  if (typeof conversationId === "string") {
    return (viewer.conversationIds ?? []).includes(conversationId);
  }

  const studentId = row["student_id"];
  if (typeof studentId === "string") return (viewer.studentIds ?? []).includes(studentId);

  const senderId = row["sender_id"] ?? row["author_id"] ?? row["requester_id"];
  if (typeof senderId === "string") return senderId === viewer.userId;

  // No ownership column to reason about: rely on RLS having filtered it already
  // only when the row carries no identity at all (e.g. a public schedule row).
  return Object.keys(row).length === 0 ? false : true;
}

/**
 * Batch form of {@link isPayloadAuthorized}: a burst of changes (an initial
 * snapshot, or a resubscribe replay) is split into what may be rendered and
 * what must be dropped and reported. Mixed batches are the normal case — one
 * unauthorized row must never suppress the authorized ones, and vice versa.
 */
export function partitionAuthorizedPayloads<T extends ChangePayload>(
  viewer: RealtimeViewer,
  payloads: readonly T[],
): { authorized: T[]; dropped: T[] } {
  const authorized: T[] = [];
  const dropped: T[] = [];
  for (const p of payloads) {
    (isPayloadAuthorized(viewer, p) ? authorized : dropped).push(p);
  }
  return { authorized, dropped };
}
