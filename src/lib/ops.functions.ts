/**
 * Read side of the operations board plus a manual job trigger.
 *
 * Reads go through `context.supabase` on purpose: the `app_events`,
 * `app_metrics`, `job_runs` and `alert_state` policies already restrict SELECT
 * to super_admin/admin, so RLS is the authorisation rather than a second check
 * that could drift from it. The manual trigger is privileged, so it verifies the
 * caller's role explicitly before touching the service role.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, fail } from "@/lib/server-errors";
import {
  ALERT_ACK_DEADLINE_MS,
  ALERT_SETTING_KEYS,
  MIN_GROUP_MEMBERS,
  resolveAlertRouting,
} from "@/lib/ops-alert-routing";

const WATCHED_METRICS = [
  "server_fn.calls",
  "server_fn.errors",
  "server_fn.latency_ms",
  "authz.denied",
  "auth.login_failed",
  "academics.enrollments",
  "exams.submissions",
  "privacy.national_id_decrypts",
] as const;

export const opsOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
    const db = context.supabase;

    const [metrics, jobs, alerts, errors] = await Promise.all([
      db
        .from("app_metrics")
        .select("metric,minute,count,sum,buckets")
        .gte("minute", since)
        .in("metric", WATCHED_METRICS as unknown as string[]),
      db
        .from("job_runs")
        .select("id,job_name,started_at,finished_at,status,rows_affected,error")
        .order("started_at", { ascending: false })
        .limit(30),
      db
        .from("alert_state")
        .select("alert_key,hits,last_fired_at,last_value,updated_at,acknowledged_at,escalated_at")
        .order("updated_at", { ascending: false })
        .limit(30),
      db
        .from("app_events")
        .select("id,created_at,level,event,route,correlation_id,error_code,duration_ms,detail")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    // An RLS refusal is the interesting failure here, so surface it instead of
    // rendering an empty board that looks healthy.
    const firstError = metrics.error ?? jobs.error ?? alerts.error ?? errors.error;
    if (firstError) fail(ErrorCode.FORBIDDEN, firstError.message);

    type MetricRow = { metric: string; count: number | string; sum: number | string };
    const totals: Record<string, { count: number; sum: number }> = {};
    for (const raw of (metrics.data ?? []) as MetricRow[]) {
      const entry = (totals[raw.metric] ??= { count: 0, sum: 0 });
      entry.count += Number(raw.count);
      entry.sum += Number(raw.sum);
    }
    const calls = totals["server_fn.calls"]?.count ?? 0;
    const failures = totals["server_fn.errors"]?.count ?? 0;
    const latency = totals["server_fn.latency_ms"];

    return {
      window: { since },
      summary: {
        calls,
        errors: failures,
        errorRate: calls > 0 ? failures / calls : 0,
        avgLatencyMs: latency && latency.count > 0 ? latency.sum / latency.count : null,
        enrollments: totals["academics.enrollments"]?.count ?? 0,
        examSubmissions: totals["exams.submissions"]?.count ?? 0,
        authzDenied: totals["authz.denied"]?.count ?? 0,
        nationalIdReveals: totals["privacy.national_id_decrypts"]?.count ?? 0,
      },
      series: metrics.data ?? [],
      jobs: jobs.data ?? [],
      alerts: alerts.data ?? [],
      events: errors.data ?? [],
    };
  });

/** Manual tick, for operators who do not want to wait for the scheduler. */
export const runOpsJobsNow = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ tick: z.enum(["frequent", "daily"]).default("frequent") }).parse(input ?? {}),
  )
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    // Read through the user's own client: RLS on `user_roles` already scopes
    // this to the caller's rows.
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const isOperator = (roles ?? []).some((r) => r.role === "super_admin" || r.role === "admin");
    if (!isOperator) fail(ErrorCode.FORBIDDEN, "not_operator");

    const { runJobs, FREQUENT_JOBS, DAILY_JOBS } = await import("@/lib/ops-jobs.server");
    const correlationId = correlationIdOf(context) ?? `manual-${Date.now().toString(36)}`;
    const results = await runJobs(
      data.tick === "daily" ? DAILY_JOBS : FREQUENT_JOBS,
      correlationId,
    );
    return { correlationId, results };
  });

/**
 * Acknowledges a standing alert. An unacknowledged alert escalates to the
 * designated individual after four hours, so this is the operator's "seen it".
 */
export const acknowledgeAlert = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ alertKey: z.string().min(1) }).parse(input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const isOperator = (roles ?? []).some((r) => r.role === "super_admin" || r.role === "admin");
    if (!isOperator) fail(ErrorCode.FORBIDDEN, "not_operator");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("alert_state")
      .update({
        acknowledged_at: new Date().toISOString(),
        acknowledged_by: context.userId,
      } as never)
      .eq("alert_key", data.alertKey);
    if (error) fail(ErrorCode.INTERNAL, error);
    return { ok: true, alertKey: data.alertKey };
  });

/* ------------------------------------------------------------ alert routing */

const ALERT_ROUTING_INPUT = z.object({
  groupAddress: z.string().trim().toLowerCase().email(),
  /** At least two named individuals: a one-person group has no fallback. */
  members: z.array(z.string().trim().toLowerCase().email()).min(MIN_GROUP_MEMBERS).max(20),
  escalationAddress: z.string().trim().toLowerCase().email(),
});

/** Current alert routing configuration plus why it does or does not deliver. */
export const alertRouting = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // RLS on `ops_settings` restricts SELECT to operators, so the read is the
    // authorisation.
    const { data, error } = await context.supabase
      .from("ops_settings")
      .select("key,value,updated_at")
      .in("key", Object.values(ALERT_SETTING_KEYS));
    if (error) fail(ErrorCode.FORBIDDEN, error.message);

    const byKey = new Map((data ?? []).map((row) => [row.key, row]));
    const raw = (key: string) => byKey.get(key)?.value;
    const config = {
      groupAddress: (raw(ALERT_SETTING_KEYS.groupAddress) as string | null) ?? null,
      groupMembers: (raw(ALERT_SETTING_KEYS.groupMembers) as string[] | null) ?? [],
      escalationAddress: (raw(ALERT_SETTING_KEYS.escalationAddress) as string | null) ?? null,
    };

    // Escalations and suppressed alerts are the audit trail operators need:
    // "did the 4-hour rule fire, and to whom".
    const { data: events } = await context.supabase
      .from("app_events")
      .select("id,created_at,level,event,detail")
      .in("event", ["ops.alert_escalated", "ops.alert_escalation_unrouted", "ops.alert_unrouted"])
      .order("created_at", { ascending: false })
      .limit(25);

    return {
      config,
      routing: resolveAlertRouting(config),
      minMembers: MIN_GROUP_MEMBERS,
      ackDeadlineHours: Math.round(ALERT_ACK_DEADLINE_MS / 3_600_000),
      updatedAt: byKey.get(ALERT_SETTING_KEYS.groupAddress)?.updated_at ?? null,
      escalationLog: events ?? [],
    };
  });

/**
 * Records the group mailbox, its confirmed members and the escalation address.
 * Nothing is sent until this exists with at least two members, so this screen
 * is the switch that unblocks operations alerts.
 */
export const saveAlertRouting = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = ALERT_ROUTING_INPUT.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const isOperator = (roles ?? []).some((r) => r.role === "super_admin" || r.role === "admin");
    if (!isOperator) fail(ErrorCode.FORBIDDEN, "not_operator");

    const members = [...new Set(data.members)];
    if (members.length < MIN_GROUP_MEMBERS) fail(ErrorCode.INVALID_INPUT, "group_too_small");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from("ops_settings").upsert(
      [
        { key: ALERT_SETTING_KEYS.groupAddress, value: data.groupAddress, updated_at: now },
        { key: ALERT_SETTING_KEYS.groupMembers, value: members, updated_at: now },
        {
          key: ALERT_SETTING_KEYS.escalationAddress,
          value: data.escalationAddress,
          updated_at: now,
        },
      ] as never,
      { onConflict: "key" },
    );
    if (error) fail(ErrorCode.INTERNAL, error);

    await supabaseAdmin.from("audit_log").insert({
      actor_id: context.userId,
      action: "ops.alert_routing.updated",
      entity: "ops_settings",
      entity_id: ALERT_SETTING_KEYS.groupAddress,
      metadata: {
        group: data.groupAddress,
        member_count: members.length,
        escalation: data.escalationAddress,
        correlation_id: correlationIdOf(context),
      },
    } as never);

    const routing = resolveAlertRouting({
      groupAddress: data.groupAddress,
      groupMembers: members,
      escalationAddress: data.escalationAddress,
    });
    return { ok: true, routing };
  });
