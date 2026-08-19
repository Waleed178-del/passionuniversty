/**
 * Staff reads over the security denial trail.
 *
 * `security-events.server.ts` writes every denied media check, refused realtime
 * subscription, dropped payload and threshold alert into `audit_log`. Only
 * `super_admin` can read that table through RLS, so the caller's role is checked
 * explicitly here and the read goes through the service client — same pattern as
 * the admissions trail.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";

type Ctx = { supabase: any; userId: string };

const AUDIT_ROLES = ["super_admin", "staff"];

export const SECURITY_CATEGORIES = ["media", "realtime", "alert"] as const;
export type SecurityCategory = (typeof SECURITY_CATEGORIES)[number];

export const SECURITY_ACTIONS: Record<SecurityCategory, string[]> = {
  media: ["security.media.denied"],
  realtime: ["security.realtime.subscription_denied", "security.realtime.payload_dropped"],
  alert: ["security.alert.threshold_exceeded"],
};

const ALL_ACTIONS = Object.values(SECURITY_ACTIONS).flat();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ListInput = z.object({
  /** Actor free text (name/email) or a user id. */
  user: z.string().trim().max(120).default(""),
  category: z.enum(["all", ...SECURITY_CATEGORIES]).default("all"),
  reason: z.string().trim().max(64).default(""),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .transform((v) => v ?? null),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .transform((v) => v ?? null),
  offset: z.number().int().min(0).max(10_000).default(0),
  limit: z.number().int().min(1).max(100).default(25),
});

async function assertStaff(ctx: Ctx) {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  const roles = (data ?? []).map((r: any) => r.role as string);
  if (!roles.some((r: string) => AUDIT_ROLES.includes(r))) fail(ErrorCode.FORBIDDEN, ctx.userId);
}

function categoryOf(action: string): SecurityCategory | null {
  for (const c of SECURITY_CATEGORIES) if (SECURITY_ACTIONS[c].includes(action)) return c;
  return null;
}

export const listSecurityAudit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = ListInput.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const ctx = context as unknown as Ctx;
    await assertStaff(ctx);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");

    let actorIds: string[] | null = null;
    if (data.user) {
      if (UUID_RE.test(data.user)) {
        actorIds = [data.user];
      } else {
        const term = `%${data.user}%`;
        const { data: profiles } = await admin
          .from("profiles")
          .select("id")
          .or(`full_name_en.ilike.${term},full_name_ar.ilike.${term},email.ilike.${term}`)
          .limit(50);
        actorIds = (profiles ?? []).map((p: any) => p.id as string);
        if (actorIds.length === 0) return { rows: [], total: 0 };
      }
    }

    const actions = data.category === "all" ? ALL_ACTIONS : SECURITY_ACTIONS[data.category];

    let q = admin
      .from("audit_log")
      .select("*", { count: "exact" })
      .in("action", actions)
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);

    if (actorIds) q = q.in("actor_id", actorIds);
    if (data.reason) q = q.eq("metadata->>reason", data.reason);
    if (data.from) q = q.gte("created_at", `${data.from}T00:00:00.000Z`);
    if (data.to) q = q.lte("created_at", `${data.to}T23:59:59.999Z`);

    const { data: rows, error, count } = await q;
    if (error) fail(ErrorCode.INTERNAL, error);

    const ids = Array.from(new Set((rows ?? []).map((r: any) => r.actor_id).filter(Boolean)));
    const names = new Map<string, string>();
    if (ids.length > 0) {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, full_name_en, full_name_ar, email")
        .in("id", ids);
      for (const p of profiles ?? [])
        names.set(p.id, p.full_name_en || p.full_name_ar || p.email || p.id);
    }

    return {
      rows: (rows ?? []).map((r: any) => {
        const metadata = (r.metadata ?? {}) as Record<string, unknown>;
        return {
          id: r.id as string,
          created_at: r.created_at as string,
          action: r.action as string,
          category: categoryOf(r.action),
          reason: (metadata["reason"] as string | undefined) ?? null,
          actor_id: r.actor_id as string | null,
          actor_name: r.actor_id ? (names.get(r.actor_id) ?? null) : null,
          entity: r.entity as string | null,
          metadata,
        };
      }),
      total: count ?? 0,
    };
  });

/**
 * Summary for the metrics chart: denials per day per category over the window,
 * the top reasons, and the current in-process counters.
 */
export const securityAuditSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = z
      .object({ days: z.number().int().min(1).max(90).default(14) })
      .safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const ctx = context as unknown as Ctx;
    await assertStaff(ctx);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");

    const since = new Date(Date.now() - data.days * 86_400_000);
    const { data: rows, error } = await admin
      .from("audit_log")
      .select("action, created_at, metadata")
      .in("action", ALL_ACTIONS)
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: true })
      .limit(5000);
    if (error) fail(ErrorCode.INTERNAL, error);

    const byDay = new Map<string, { day: string; media: number; realtime: number; alert: number }>();
    for (let i = 0; i < data.days; i += 1) {
      const day = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      byDay.set(day, { day, media: 0, realtime: 0, alert: 0 });
    }
    const reasons = new Map<string, number>();
    let media = 0;
    let realtime = 0;
    let alerts = 0;

    for (const r of rows ?? []) {
      const category = categoryOf(r.action as string);
      if (!category) continue;
      const day = String(r.created_at).slice(0, 10);
      const bucket = byDay.get(day) ?? { day, media: 0, realtime: 0, alert: 0 };
      bucket[category] += 1;
      byDay.set(day, bucket);
      if (category === "media") media += 1;
      else if (category === "realtime") realtime += 1;
      else alerts += 1;
      const reason = (r.metadata as any)?.reason;
      if (typeof reason === "string") reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    }

    const { securityMetrics } = await import("@/lib/security-events.server");

    return {
      series: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)),
      totals: { media, realtime, alerts, all: media + realtime + alerts },
      topReasons: [...reasons.entries()]
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      liveCounters: securityMetrics(),
    };
  });
