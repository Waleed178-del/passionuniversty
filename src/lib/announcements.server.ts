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
 * Turns a teacher's campus-wide draft into a two-person approval request. The
 * teacher may propose but not approve their own request (the MPA state machine
 * and its database trigger both enforce that), so the broadcast reaches students
 * only once a registrar, student-affairs officer or administrator signs it off.
 */
async function requestBroadcastApproval(ctx: Ctx, input: SaveAnnouncementValue) {
  const { proposeAction } = await import("@/lib/mpa.server");
  const request = await proposeAction(
    ctx.userId,
    "announcement.broadcast_all",
    {
      titleAr: input.titleAr,
      titleEn: input.titleEn,
      bodyAr: input.bodyAr,
      bodyEn: input.bodyEn,
      replyAllowed: input.replyAllowed,
      ...(input.publishAt ? { publishAt: input.publishAt } : {}),
      expiresAt: input.expiresAt ?? null,
    },
    `Campus-wide broadcast requested by author: ${input.titleEn}`.slice(0, 1000),
  );

  await writeAudit(ctx, "announcements.broadcast_requested", request.id, {
    audience: "all_students",
    publish_at: input.publishAt ?? null,
  });
  log({
    event: "announcements.broadcast_requested",
    userId: ctx.userId,
    correlationId: ctx.correlationId ?? null,
    detail: { request: request.id },
  });

  return { announcement: null, notified: 0, pending: true as const, requestId: request.id };
}

/**
 * Creates or updates an announcement through the caller's own client, so an
 * unauthorised course is refused by RLS rather than by a role list here.
 * Editing an already-notified announcement does NOT re-notify.
 *
 * One exception to "RLS decides": a campus-wide broadcast is not writable by a
 * teacher, so instead of surfacing RLS's opaque refusal the draft is turned into
 * an approval request. The announcement row is created by the approval, not
 * here, and is attributed to the teacher who asked for it.
 */
export async function saveAnnouncement(ctx: Ctx, input: SaveAnnouncementValue) {
  if (input.audience === "all_students" && !input.id) {
    const { isAdmin } = await authorableCourses(ctx);
    if (!isAdmin) return requestBroadcastApproval(ctx, input);
  }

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

  return { announcement: row, notified, pending: false as const, requestId: null };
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

/* ------------------------------------------------- replies (Phase 4.2) */

/**
 * Teacher→class broadcast replies.
 *
 * The plan's correction to the naive design: do NOT create a conversation per
 * recipient at publish time (a 400-student roster would produce 400
 * conversations and 800 participant rows per send, and the teacher's inbox
 * becomes unusable). The announcement itself is the broadcast parent, and a
 * private thread is materialised LAZILY the first time one student replies.
 *
 * The reply path runs with the service role because a student may not insert a
 * conversation participant for the teacher; entitlement is therefore checked
 * first through the caller's own client, where RLS decides whether the
 * announcement is visible to them at all.
 */
export type AnnouncementThread = {
  id: string;
  announcement_id: string;
  student_user_id: string;
  conversation_id: string;
  created_at: string;
  updated_at: string;
};

/** Ensures the caller may reply, returning the announcement as they see it. */
async function readableAnnouncement(ctx: Ctx, id: string): Promise<AnnouncementRow> {
  const { data, error } = await ctx.supabase
    .from("announcements")
    .select(ROW)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  // Invisible under the read policy is indistinguishable from absent, on purpose.
  if (!data) throw new Error("not_found");
  return data as AnnouncementRow;
}

/**
 * Returns the caller's private thread for one announcement, creating it (and
 * its conversation) on first use. Safe against a double click: the unique
 * (announcement_id, student_user_id) index decides the winner and the loser
 * re-reads the existing row.
 */
async function ensureThread(ctx: Ctx, row: AnnouncementRow): Promise<AnnouncementThread> {
  const db = await admin();

  const existing = await db
    .from("announcement_threads")
    .select("*")
    .eq("announcement_id", row.id)
    .eq("student_user_id", ctx.userId)
    .maybeSingle();
  if (existing.data) return existing.data as AnnouncementThread;

  const title = (row.title_ar || row.title_en).slice(0, 120);
  const { data: conversation, error: conversationError } = await db
    .from("conversations")
    .insert({ title, is_group: false, created_by: row.author_id })
    .select("id")
    .single();
  if (conversationError) throw new Error(conversationError.message);

  await db.from("conversation_participants").insert([
    { conversation_id: conversation.id, user_id: row.author_id },
    { conversation_id: conversation.id, user_id: ctx.userId },
  ]);

  const { data: thread, error: threadError } = await db
    .from("announcement_threads")
    .insert({
      announcement_id: row.id,
      student_user_id: ctx.userId,
      conversation_id: conversation.id,
    })
    .select("*")
    .maybeSingle();

  if (threadError || !thread) {
    // Lost the race: drop the conversation we just made and use the winner's.
    await db.from("conversations").delete().eq("id", conversation.id);
    const winner = await db
      .from("announcement_threads")
      .select("*")
      .eq("announcement_id", row.id)
      .eq("student_user_id", ctx.userId)
      .maybeSingle();
    if (!winner.data) throw new Error(threadError?.message ?? "internal");
    return winner.data as AnnouncementThread;
  }

  log({
    event: "announcements.thread_opened",
    detail: { announcement: row.id, conversation: conversation.id },
  });
  return thread as AnnouncementThread;
}

/** Posts a reply into the caller's lazily-created thread and pings the author. */
export async function replyToAnnouncement(ctx: Ctx, id: string, body: string) {
  const row = await readableAnnouncement(ctx, id);
  if (!row.reply_allowed) throw new Error("forbidden");
  if (row.author_id === ctx.userId) throw new Error("forbidden");

  const thread = await ensureThread(ctx, row);
  const db = await admin();

  const { error } = await db
    .from("messages")
    .insert({ conversation_id: thread.conversation_id, sender_id: ctx.userId, body });
  if (error) throw new Error(error.message);

  await db
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", thread.conversation_id);
  await db
    .from("announcement_threads")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", thread.id);

  await db.from("notifications").insert({
    user_id: row.author_id,
    source_system: "lms" as never,
    title: row.title_ar || row.title_en,
    message: body.slice(0, 280),
    link: "/messaging",
  });

  await writeAudit(ctx, "announcements.reply", row.id, { conversation_id: thread.conversation_id });
  return { conversationId: thread.conversation_id };
}

/**
 * Reply threads on one announcement, for its author. Reads through the caller's
 * client so the author-or-admin read policy is the authorisation.
 */
export async function announcementThreads(ctx: Ctx, id: string) {
  const { data, error } = await ctx.supabase
    .from("announcement_threads")
    .select("id,announcement_id,student_user_id,conversation_id,created_at,updated_at")
    .eq("announcement_id", id)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  const threads = (data ?? []) as AnnouncementThread[];
  if (!threads.length) return { threads: [], participants: [] as ChatName[] };

  // Names come from the service role: profiles RLS hides other users' rows, and
  // only the display name is returned — never contact details.
  const db = await admin();
  const { data: profiles } = await db
    .from("profiles")
    .select("id,full_name_ar,full_name_en")
    .in(
      "id",
      threads.map((thread) => thread.student_user_id),
    );
  return { threads, participants: (profiles ?? []) as ChatName[] };
}

export type ChatName = { id: string; full_name_ar: string | null; full_name_en: string | null };

/**
 * The caller's OWN private thread on one announcement, with its messages.
 *
 * Student side of `announcementThreads`: the thread lookup is scoped to
 * `ctx.userId` (so it can only ever be their own), and the messages are read
 * through the caller's client, where the conversation-participant policy is the
 * authorisation. Returns an empty thread rather than an error when the student
 * has not written yet — that is the normal first state.
 */
export async function myAnnouncementThread(ctx: Ctx, id: string) {
  const row = await readableAnnouncement(ctx, id);

  const { data: thread, error: threadError } = await ctx.supabase
    .from("announcement_threads")
    .select("id,conversation_id")
    .eq("announcement_id", row.id)
    .eq("student_user_id", ctx.userId)
    .maybeSingle();
  if (threadError) throw new Error(threadError.message);

  const author = await namesOfAuthors([row.author_id]);
  const authorName = author.get(row.author_id) ?? null;
  if (!thread) return { conversationId: null, authorName, messages: [] as ThreadMessage[] };

  const { data, error } = await ctx.supabase
    .from("messages")
    .select("id,sender_id,body,created_at")
    .eq("conversation_id", thread.conversation_id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);

  const messages = (data ?? []).map((message) => ({
    id: message.id,
    body: message.body,
    created_at: message.created_at,
    mine: message.sender_id === ctx.userId,
  }));
  return { conversationId: thread.conversation_id, authorName, messages };
}

export type ThreadMessage = { id: string; body: string; created_at: string; mine: boolean };

/** Display names only, through the service role (profiles RLS hides others). */
async function namesOfAuthors(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const db = await admin();
  const { data } = await db
    .from("profiles")
    .select("id,full_name_ar,full_name_en")
    .in("id", unique);
  return new Map(
    (data ?? []).map((row) => [row.id, row.full_name_en || row.full_name_ar || ""] as const),
  );
}
