/**
 * Structured logging, metrics and the app_events sink (Phase 2).
 *
 * Rules this file exists to enforce:
 *  - one line of JSON per event, so logs are queryable instead of free-form;
 *  - every payload passes through `redact()` first, so the observability layer
 *    can never leak what Phase 1 encrypted;
 *  - the sink NEVER blocks or fails a response: writes are fire-and-forget with
 *    a bounded queue and a hard timeout, mirrored to stdout so a database
 *    outage still leaves a trail;
 *  - metrics are APPENDED as increments, never `UPDATE`d on a shared
 *    metric-minute row (that serialises the whole app under load). The Phase 3
 *    rollup job folds them into `app_metrics`.
 */
import { redact } from "@/lib/redact";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogFields {
  event: string;
  level?: LogLevel;
  correlationId?: string | null;
  userId?: string | null;
  route?: string | null;
  durationMs?: number | null;
  errorCode?: string | null;
  detail?: unknown;
}

const SINK_LEVELS: LogLevel[] = ["warn", "error"];
const MAX_QUEUE = 200;
const SINK_TIMEOUT_MS = 2_000;

let queued = 0;
let dropped = 0;

/**
 * Per-worker id so metric increments from different instances never collide.
 * Generated LAZILY: the Worker runtime forbids random generation in global
 * scope, and a module-scope `crypto.randomUUID()` here crashed every SSR
 * request with an unhandled 500.
 */
let instanceId: string | undefined;
function instanceIdOf(): string {
  if (!instanceId) instanceId = crypto.randomUUID().slice(0, 8);
  return instanceId;
}


function minuteOf(date = new Date()): string {
  const d = new Date(date);
  d.setUTCSeconds(0, 0);
  return d.toISOString();
}

/** Fixed at design time; never recomputed, or historical buckets stop comparing. */
export const LATENCY_BUCKETS_MS = [50, 100, 250, 500, 1000, 2500, 5000, 10000];

export function latencyBucket(durationMs: number): string {
  for (const boundary of LATENCY_BUCKETS_MS) {
    if (durationMs <= boundary) return `le_${boundary}`;
  }
  return "gt_10000";
}

async function withTimeout(promise: Promise<unknown>): Promise<void> {
  await Promise.race([
    promise,
    new Promise((resolve) => setTimeout(resolve, SINK_TIMEOUT_MS)),
  ]).catch(() => undefined);
}

/** Fire-and-forget: the caller never awaits the sink. */
function enqueue(work: () => Promise<unknown>): void {
  if (queued >= MAX_QUEUE) {
    dropped += 1;
    return;
  }
  queued += 1;
  void withTimeout(work()).finally(() => {
    queued -= 1;
  });
}

export function droppedSinkWrites(): number {
  return dropped;
}

/** Structured log line. Always reaches stdout; warn/error also reach the sink. */
export function log(fields: LogFields): void {
  const level = fields.level ?? "info";
  const line = {
    ts: new Date().toISOString(),
    level,
    event: fields.event,
    correlation_id: fields.correlationId ?? null,
    user_id: fields.userId ?? null,
    route: fields.route ?? null,
    duration_ms: fields.durationMs ?? null,
    error_code: fields.errorCode ?? null,
    detail: fields.detail === undefined ? undefined : redact(fields.detail),
  };
  const serialized = JSON.stringify(line);
  if (level === "error") console.error(serialized);
  else if (level === "warn") console.warn(serialized);
  else console.log(serialized);

  if (!SINK_LEVELS.includes(level)) return;
  enqueue(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return supabaseAdmin.from("app_events").insert({
      level,
      event: line.event,
      correlation_id: line.correlation_id,
      user_id: line.user_id,
      route: line.route,
      duration_ms: line.duration_ms,
      error_code: line.error_code,
      detail: (line.detail ?? null) as never,
    });
  });
}

export function logWarn(fields: Omit<LogFields, "level">): void {
  log({ ...fields, level: "warn" });
}

export function logError(fields: Omit<LogFields, "level">): void {
  log({ ...fields, level: "error" });
}

/** Appends one metric increment. Never blocks the caller. */
export function metric(name: string, value = 1, bucket?: string): void {
  enqueue(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return supabaseAdmin.from("app_metric_increments").insert({
      metric: name,
      minute: minuteOf(),
      instance_id: instanceIdOf(),
      value,
      bucket: bucket ?? null,
    });
  });
}

/** Counter plus latency histogram for one server call. */
export function observeLatency(name: string, durationMs: number): void {
  metric(name, durationMs, latencyBucket(durationMs));
}

export const METRICS = {
  serverFnCalls: "server_fn.calls",
  serverFnErrors: "server_fn.errors",
  serverFnLatency: "server_fn.latency_ms",
  permissionDenied: "authz.denied",
  loginFailures: "auth.login_failed",
  enrollments: "academics.enrollments",
  examSubmissions: "exams.submissions",
  announcementsPublished: "announcements.published",
  nationalIdDecrypts: "privacy.national_id_decrypts",
  securityDenied: "security.denied",
} as const;
