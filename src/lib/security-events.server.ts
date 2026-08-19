/**
 * Audit + metrics sink for denied permission checks.
 *
 * Denials are written to `audit_log` (durable, queryable by staff) as the
 * service role, and counted in a per-instance metrics map so an operator can see
 * a spike without scanning the log. Counters are best-effort/in-memory: the
 * audit rows are the source of truth.
 */
import type { SecurityEvent } from "@/lib/security-events.schemas";

export const SECURITY_EVENT_ACTIONS = {
  media_denied: "security.media.denied",
  realtime_subscription_denied: "security.realtime.subscription_denied",
  realtime_payload_dropped: "security.realtime.payload_dropped",
} as const;

type Counter = { count: number; firstSeen: string; lastSeen: string };

const counters = new Map<string, Counter>();

function bump(key: string) {
  const now = new Date().toISOString();
  const existing = counters.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastSeen = now;
    return;
  }
  counters.set(key, { count: 1, firstSeen: now, lastSeen: now });
}

export type SecurityMetric = { key: string } & Counter;

export function securityMetrics(): SecurityMetric[] {
  return [...counters.entries()]
    .map(([key, c]) => ({ key, ...c }))
    .sort((a, b) => b.count - a.count);
}

/** Test seam. */
export function resetSecurityMetrics() {
  counters.clear();
}

export async function recordSecurityEvent(
  event: SecurityEvent,
  actorId: string | null,
): Promise<{ ok: true }> {
  const action = SECURITY_EVENT_ACTIONS[event.kind];
  bump(`${action}:${event.reason}`);

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_log").insert({
      actor_id: actorId,
      action,
      entity: event.kind === "media_denied" ? "storage.objects" : "realtime",
      entity_id: null,
      metadata: {
        reason: event.reason,
        outcome: "denied",
        ...(event.kind === "media_denied"
          ? { operation: event.operation, bucket: event.bucket, path: event.path }
          : { table: event.table, channel: event.channel }),
      } as never,
    });
  } catch {
    // Never let auditing break the caller's flow; the counter still recorded it.
  }
  return { ok: true };
}
