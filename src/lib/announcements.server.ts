/**
 * Announcements (Phase 4.1).
 *
 * Design decision recorded in the plan: the announcement is stored ONCE and its
 * audience is resolved at READ time by RLS (`Members read published
 * announcements`). Publish-time fan-out writes *notifications only*, never a
 * copy of the content, so a student who enrols the day after publication still
 * sees the announcement in the list — they simply did not get the ping.
 *
 * Authorisation is RLS, not code: a teacher may only write announcements for a
 * course they instruct (`private.is_instructor_of_course`), administrators may
 * write any. This module therefore shapes reads, performs the fan-out with the
 * service role (a teacher cannot insert notifications for other users), and
 * records the audit row.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { ListAnnouncementsValue, SaveAnnouncementValue } from "@/lib/announcements.schemas";
import { log, metric, METRICS } from "@/lib/log.server";

type Ctx = {
  supabase: SupabaseClient<Database>;
  userId: string;
  correlationId?: string | null;
};

const ROW =
  "id,author_id,audience,course_id,term_id,title_ar,title_en,body_ar,body_en,reply_allowed,publish_at,expires_at,notified_at,created_at";

const NOTIFY_CHUNK = 500;

export type AnnouncementRow = {
  id: string;
  author_id: string;
  audience: string;
  course_id: string | null;
  term_id: string | null;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  reply_allowed: boolean;
  publish_at: string;
  expires_at: string | null;
  notified_at: string | null;
  created_at: string;
  course?: { id: string; code: string; title_ar: string; title_en: string } | null;
};

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function writeAudit(
  ctx: Ctx,
  action: string,
  entityId: string,
  metadata: Record<string, unknown>,
) {
  const db = await admin();
  await db.from("audit_log").insert({
    actor_id: ctx.userId,
    action,
    entity: "announcements",
    entity_id: entityId,
    metadata: {
      ...metadata,
      ...(ctx.correlationId ? { correlation_id: ctx.correlationId } : {}),
    } as never,
  });
}

/* ------------------------------------------------------------------- reads */

/** Courses the caller may address: taught courses for teachers, all for admins. */
export async function authorableCourses(ctx: Ctx) {
  const { data: roles } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId);
  const isAdmin = (roles ?? []).some(
    (r) => r.role === "super_admin" || r.role === "admin" || r.role === "registrar",
  );

  if (isAdmin) {
    const { data } = await ctx.supabase
      .from("courses")
      .select("id,code,title_ar,title_en")
      .order("code")
      .limit(500);
    return { isAdmin, courses: data ?? [] };
  }

  const { data } = await ctx.supabase
    .from("course_instructors")
    .select("course_id,courses(id,code,title_ar,title_en)")
    .eq("teacher_id", ctx.userId);
  const courses = (data ?? [])
    .map((r) => (r as { courses: unknown }).courses as AnnouncementRow["course"])
    .filter((c): c is NonNullable<AnnouncementRow["course"]> => !!c);
  // A teacher can hold the same course across several terms.
  const unique = new Map(courses.map((c) => [c.id, c]));
  return { isAdmin, courses: [...unique.values()] };
}

/**
 * `inbox` relies entirely on the read policy (published, unexpired, addressed
 * to the caller). `mine` returns the caller's own rows including scheduled and
 * expired ones, which the manage policy already permits.
 */
export async function listAnnouncements(ctx: Ctx, input: ListAnnouncementsValue) {
  let query = ctx.supabase
    .from("announcements")
    .select(`${ROW},courses(id,code,title_ar,title_en)`)
    .order("publish_at", { ascending: false })
    .limit(input.limit);

  if (input.scope === "mine") query = query.eq("author_id", ctx.userId);
  if (input.courseId) query = query.eq("course_id", input.courseId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const { courses, ...rest } = row as Record<string, unknown> & { courses?: unknown };
    return { ...rest, course: (courses ?? null) as AnnouncementRow["course"] } as AnnouncementRow;
  });
}

/* ------------------------------------------------------------------ writes */

function columnsOf(input: SaveAnnouncementValue, authorId: string) {
  return {
    author_id: authorId,
    audience: input.audience,
    course_id: input.audience === "course" ? (input.courseId ?? null) : (input.courseId ?? null),
    term_id: input.termId ?? null,
    title_ar: input.titleAr,
    title_en: input.titleEn,
    body_ar: input.bodyAr,
    body_en: input.bodyEn,
    reply_allowed: input.replyAllowed,
    publish_at: input.publishAt ?? new Date().toISOString(),
    expires_at: input.expiresAt ?? null,
  };
}

/**
 * Creates or updates an announcement through the caller's own client, so an
 * unauthorised course is refused by RLS rather than by a role list here.
 * Editing an already-notified announcement does NOT re-notify.
 */
export async function saveAnnouncement(ctx: Ctx, input: SaveAnnouncementValue) {
  const columns = columnsOf(input, ctx.userId);

  const { data, error } = input.id
    ? await ctx.supabase
        .from("announcements")
        .update(columns)
        .eq("id", input.id)
        .select(ROW)
        .maybeSingle()
    : await ctx.supabase.from("announcements").insert(columns).select(ROW).maybeSingle();

  if (error) throw new Error(error.message === "" ? "forbidden" : error.message);
  if (!data) throw new Error("forbidden");
  const row = data as AnnouncementRow;

  await writeAudit(ctx, input.id ? "announcements.update" : "announcements.create", row.id, {
    audience: row.audience,
    course_id: row.course_id,
    publish_at: row.publish_at,
  });

  // Publishing now pings immediately; a future publish_at is picked up by the
  // `announcement_fanout` ops job on the next tick.
  let notified = 0;
  if (!row.notified_at && new Date(row.publish_at).getTime() <= Date.now()) {
    notified = await fanOutAnnouncement(row);
  }

  return { announcement: row, notified };
}

export async function deleteAnnouncement(ctx: Ctx, id: string) {
  const { error, count } = await ctx.supabase
    .from("announcements")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw new Error(error.message);
  if (!count) throw new Error("forbidden");
  await writeAudit(ctx, "announcements.delete", id, {});
  return { ok: true };
}

/* ---------------------------------------------------------------- fan-out */

/** Resolves the recipient user ids for one announcement. */
async function recipientsOf(row: AnnouncementRow): Promise<string[]> {
  const db = await admin();

  if (row.audience === "all_students") {
    const { data } = await db.from("user_roles").select("user_id").eq("role", "student");
    return [...new Set((data ?? []).map((r) => r.user_id))];
  }

  if (!row.course_id) return [];
  let enrolled = db.from("enrollments").select("student_id").eq("course_id", row.course_id);
  if (row.term_id) enrolled = enrolled.eq("term_id", row.term_id);
  const { data: rows } = await enrolled;
  const studentIds = [...new Set((rows ?? []).map((r) => r.student_id))];
  if (!studentIds.length) return [];

  const { data: students } = await db
    .from("students")
    .select("user_id")
    .in("id", studentIds)
    .not("user_id", "is", null);
  return [...new Set((students ?? []).map((s) => s.user_id).filter(Boolean))] as string[];
}

/**
 * Writes one notification per recipient and stamps `notified_at`. Idempotent by
 * the stamp: a retry after a partial failure re-sends to that audience only
 * while the stamp is still null, and the stamp is written last on purpose —
 * a duplicate ping is preferable to a silent unpublished announcement.
 */
export async function fanOutAnnouncement(row: AnnouncementRow): Promise<number> {
  const db = await admin();
  const recipients = await recipientsOf(row);

  const title = row.title_ar || row.title_en;
  const message = (row.body_ar || row.body_en).slice(0, 280);
  const source = row.audience === "course" ? "lms" : "system";

  for (let i = 0; i < recipients.length; i += NOTIFY_CHUNK) {
    const chunk = recipients.slice(i, i + NOTIFY_CHUNK).map((userId) => ({
      user_id: userId,
      source_system: source as never,
      title,
      message,
      link: "/announcements",
    }));
    if (chunk.length) await db.from("notifications").insert(chunk);
  }

  await db
    .from("announcements")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", row.id)
    .is("notified_at", null);

  metric(METRICS.announcementsPublished);
  log({
    event: "announcements.published",
    detail: { id: row.id, audience: row.audience, recipients: recipients.length },
  });
  return recipients.length;
}

/**
 * Ops job body: publishes announcements whose scheduled time has arrived.
 * Bounded per run; the next tick catches up.
 */
export async function fanOutDueAnnouncements(limit = 50): Promise<number> {
  const db = await admin();
  const { data } = await db
    .from("announcements")
    .select(ROW)
    .is("notified_at", null)
    .lte("publish_at", new Date().toISOString())
    .order("publish_at")
    .limit(limit);

  let total = 0;
  for (const row of (data ?? []) as AnnouncementRow[]) {
    total += await fanOutAnnouncement(row);
  }
  return total;
}
