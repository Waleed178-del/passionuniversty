/**
 * Admissions workflow audit reads for staff.
 *
 * Every attempt, denial and success written by `admissions-workflow.server.ts`
 * lands in `audit_log` with `entity = 'admissions'`. Only `super_admin` can read
 * that table through RLS, so this module checks the caller's role explicitly and
 * then reads with the service client — that keeps registrar/dean oversight
 * possible without widening the table's policy.
 */
import { pgrstSafeTerm } from "@/lib/pgrst-filter";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";

type Ctx = { supabase: any; userId: string };

/** Roles allowed to inspect the admissions audit trail. */
const AUDIT_ROLES = ["super_admin", "registrar", "dean", "staff", "student_affairs"];

/** Workflow actions the trail can be narrowed to. */
export const AUDIT_ACTIONS = [
  "admissions.decide",
  "admissions.offer_response",
  "interviews.book",
  "interviews.cancel",
  "interviews.complete",
  "interview_slots.create",
  "interview_slots.delete",
] as const;

export const AUDIT_OUTCOMES = ["attempt", "success", "denied"] as const;

const ListInput = z.object({
  /** Free text: student number, student name or email. */
  student: z.string().trim().max(120).default(""),
  action: z.enum(["all", ...AUDIT_ACTIONS]).default("all"),
  outcome: z.enum(["all", ...AUDIT_OUTCOMES]).default("all"),
  /** Actor free text (name/email) or a user id. */
  actor: z.string().trim().max(120).default(""),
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const listAdmissionsAudit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = ListInput.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }): Promise<any> => {
    const ctx = context as unknown as Ctx;

    const { data: roleRows } = await ctx.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", ctx.userId);
    const roles = (roleRows ?? []).map((r: any) => r.role as string);
    if (!roles.some((r: string) => AUDIT_ROLES.includes(r))) fail(ErrorCode.FORBIDDEN, ctx.userId);

    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");

    // Resolve the student filter to concrete student ids first; the trail stores
    // ids in metadata, not names.
    let studentIds: string[] | null = null;
    if (data.student) {
      if (UUID_RE.test(data.student)) {
        studentIds = [data.student];
      } else {
        const term = `%${data.student}%`;
        const { data: byNumber } = await admin
          .from("students")
          .select("id,user_id,student_number")
          .ilike("student_number", term)
          .limit(50);
        const { data: profiles } = await admin
          .from("profiles")
          .select("id")
          .or(
            `full_name_en.ilike."%${pgrstSafeTerm(data.student)}%",full_name_ar.ilike."%${pgrstSafeTerm(data.student)}%",email.ilike."%${pgrstSafeTerm(data.student)}%"`,
          )
          .limit(50);
        const userIds = (profiles ?? []).map((p: any) => p.id);
        let byUser: any[] = [];
        if (userIds.length > 0) {
          const { data: rows } = await admin
            .from("students")
            .select("id")
            .in("user_id", userIds)
            .limit(100);
          byUser = rows ?? [];
        }
        studentIds = Array.from(
          new Set([...(byNumber ?? []), ...byUser].map((r: any) => r.id as string)),
        );
        if (studentIds.length === 0) return { rows: [], total: 0 };
      }
    }

    // Resolve the actor filter to user ids.
    let actorIds: string[] | null = null;
    if (data.actor) {
      if (UUID_RE.test(data.actor)) {
        actorIds = [data.actor];
      } else {
        const term = `"%${pgrstSafeTerm(data.actor)}%"`;
        const { data: profiles } = await admin
          .from("profiles")
          .select("id")
          .or(`full_name_en.ilike.${term},full_name_ar.ilike.${term},email.ilike.${term}`)
          .limit(50);
        actorIds = (profiles ?? []).map((p: any) => p.id as string);
        if (actorIds.length === 0) return { rows: [], total: 0 };
      }
    }

    let q = admin
      .from("audit_log")
      .select("*", { count: "exact" })
      .eq("entity", "admissions")
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);

    if (data.action !== "all") q = q.like("action", `${data.action}%`);
    if (data.outcome !== "all") q = q.like("action", `%.${data.outcome}`);
    if (actorIds) q = q.in("actor_id", actorIds);
    if (studentIds) q = q.in("metadata->>studentId", studentIds);
    if (data.from) q = q.gte("created_at", `${data.from}T00:00:00.000Z`);
    if (data.to) q = q.lte("created_at", `${data.to}T23:59:59.999Z`);

    const { data: rows, error, count } = await q;
    if (error) fail(ErrorCode.INTERNAL, error);

    // Decorate with actor names; the log itself only stores ids.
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
        const parts = String(r.action).split(".");
        const outcome = AUDIT_OUTCOMES.includes(parts[parts.length - 1] as any)
          ? parts.pop()!
          : null;
        return {
          id: r.id as string,
          created_at: r.created_at as string,
          action: parts.join("."),
          outcome,
          actor_id: r.actor_id as string | null,
          actor_name: r.actor_id ? (names.get(r.actor_id) ?? null) : null,
          entity_id: r.entity_id as string | null,
          metadata: (r.metadata ?? {}) as Record<string, unknown>,
        };
      }),
      total: count ?? 0,
    };
  });
