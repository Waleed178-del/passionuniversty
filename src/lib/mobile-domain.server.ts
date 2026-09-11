/**
 * Adapter layer for the mobile REST facade.
 *
 * Rule for this file: no business rules live here. Every function below either
 * calls an existing domain module (`dashboard.server`, `timetable.server`,
 * `courses.server`, `fees.server`, ...) or performs a plain caller-scoped read
 * that row-level rules already govern. Its only job is shared lookups
 * (current term, own student row) and camelCase DTO shaping, so no endpoint
 * re-implements either.
 */
import type { MobileCtx } from "@/lib/mobile-auth.server";
import { MobileError } from "@/lib/mobile-response.server";

export type Ctx = { supabase: any; userId: string };

/** The domain modules take `{ supabase, userId }`; strip the locale. */
export function domainCtx(ctx: MobileCtx): Ctx {
  return { supabase: ctx.supabase, userId: ctx.userId };
}

export function pick(locale: "ar" | "en", ar: unknown, en: unknown): string | null {
  const primary = locale === "ar" ? ar : en;
  const fallback = locale === "ar" ? en : ar;
  return (primary as string) || (fallback as string) || null;
}

/** The single active term, as the web app resolves it. */
export async function activeTerm(ctx: MobileCtx) {
  const { data } = await ctx.supabase
    .from("academic_terms")
    .select("id,name_ar,name_en,start_date,end_date")
    .eq("is_active", true)
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

/** The caller's own student row id, or a 403 when they are not a student. */
export async function myStudentId(ctx: MobileCtx): Promise<string> {
  const { data } = await ctx.supabase
    .from("students")
    .select("id")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (!data?.id) throw new MobileError("forbidden", "no student record");
  return data.id as string;
}

export async function rolesOf(ctx: MobileCtx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role);
}

/* ------------------------------- mappers ------------------------------- */

export function mapTerm(locale: "ar" | "en", row: any) {
  if (!row) return null;
  return {
    id: row.id,
    name: pick(locale, row.name_ar, row.name_en),
    startDate: row.start_date ?? null,
    endDate: row.end_date ?? null,
  };
}

export function mapCourse(locale: "ar" | "en", row: any) {
  if (!row) return null;
  return {
    id: row.id ?? null,
    code: row.code ?? null,
    title: pick(locale, row.title_ar, row.title_en),
    credits: row.credits ?? null,
  };
}

export function mapEnrollmentGrade(locale: "ar" | "en", row: any) {
  return {
    enrollmentId: row.id,
    course: mapCourse(locale, row.courses ?? null),
    termId: row.term_id ?? null,
    released: Boolean(row.final_released),
    score: row.final_released ? (row.computed_total ?? row.grade ?? null) : null,
    letter: row.final_released ? (row.grade_letter ?? row.grade_code ?? null) : null,
  };
}

export function mapInvoice(row: any) {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number ?? null,
    status: row.status,
    currency: row.currency ?? "SYP",
    subtotalAmount: Number(row.subtotal_amount ?? 0),
    discountAmount: Number(row.discount_amount ?? 0),
    totalAmount: Number(row.total_amount ?? 0),
    paidAmount: Number(row.paid_amount ?? 0),
    issuedAt: row.issued_at ?? null,
    dueAt: row.due_at ?? null,
    lines: (row.invoice_lines ?? []).map((l: any) => ({
      id: l.id,
      description: l.description,
      quantity: Number(l.quantity ?? 1),
      unitAmount: Number(l.unit_amount ?? 0),
      lineTotal: Number(l.line_total ?? 0),
    })),
  };
}

export function mapPayment(row: any) {
  return {
    id: row.id,
    invoiceId: row.invoice_id ?? null,
    amount: Number(row.amount ?? 0),
    currency: row.currency ?? "SYP",
    method: row.payment_method ?? null,
    paymentDate: row.payment_date ?? null,
    status: row.status,
    receipt: row.receipts
      ? {
          id: row.receipts.id,
          receiptNumber: row.receipts.receipt_number,
          balanceAfter: Number(row.receipts.balance_after ?? 0),
          generatedAt: row.receipts.generated_at ?? null,
        }
      : null,
  };
}

export function mapNotification(row: any) {
  return {
    id: row.id,
    title: row.title,
    message: row.message ?? null,
    link: row.link ?? null,
    sourceSystem: row.source_system ?? null,
    read: Boolean(row.read_at),
    createdAt: row.created_at,
  };
}

export function mapTicket(row: any) {
  return {
    id: row.id,
    subject: row.subject,
    category: row.category,
    priority: row.priority,
    status: row.status,
    createdAt: row.created_at ?? null,
    lastActivityAt: row.last_activity_at ?? null,
  };
}

export function mapRequest(row: any) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description ?? null,
    status: row.status,
    currentStage: row.current_stage ?? null,
    dueAt: row.due_at ?? null,
    createdAt: row.created_at ?? null,
  };
}

export function mapDocument(doc: { filename: string; base64: string }) {
  // Generated PDFs have no stored object, so there is nothing to sign a URL
  // for; the bytes are returned base64-encoded in the JSON envelope instead.
  return { filename: doc.filename, contentType: "application/pdf", base64: doc.base64 };
}

/* ------------------------------- reads -------------------------------- */

/** Courses the caller is enrolled in for a term (or all terms when null). */
export async function myCourses(ctx: MobileCtx, termId: string | null) {
  const studentId = await myStudentId(ctx);
  let q = ctx.supabase
    .from("enrollments")
    .select(
      "id,term_id,status,courses(id,code,title_ar,title_en,credits)",
    )
    .eq("student_id", studentId);
  if (termId) q = q.eq("term_id", termId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    enrollmentId: row.id,
    termId: row.term_id ?? null,
    status: row.status ?? null,
    course: mapCourse(ctx.locale, row.courses),
  }));
}

/** Full grade history for the caller; unreleased grades stay hidden. */
export async function myGrades(ctx: MobileCtx) {
  const studentId = await myStudentId(ctx);
  const { data, error } = await ctx.supabase
    .from("enrollments")
    .select(
      "id,term_id,grade,grade_letter,grade_code,computed_total,final_released,courses(id,code,title_ar,title_en,credits)",
    )
    .eq("student_id", studentId);
  if (error) throw error;
  return (data ?? []).map((row: any) => mapEnrollmentGrade(ctx.locale, row));
}

export async function myNotifications(
  ctx: MobileCtx,
  opts: { page: number; pageSize: number; unreadOnly: boolean },
) {
  const from = (opts.page - 1) * opts.pageSize;
  let q = ctx.supabase
    .from("notifications")
    .select("id,title,message,link,source_system,read_at,created_at", { count: "exact" })
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .range(from, from + opts.pageSize - 1);
  if (opts.unreadOnly) q = q.is("read_at", null);
  const { data, error, count } = await q;
  if (error) throw error;
  return { items: (data ?? []).map(mapNotification), total: count ?? 0 };
}

export async function markNotifications(ctx: MobileCtx, ids: string[] | "all") {
  let q = ctx.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", ctx.userId)
    .is("read_at", null);
  if (ids !== "all") q = q.in("id", ids);
  const { error } = await q;
  if (error) throw error;
  return { updated: true };
}

/** The caller's own requests (staff queues stay on the web app). */
export async function myRequests(ctx: MobileCtx) {
  const { data, error } = await ctx.supabase
    .from("requests")
    .select("id,type,title,description,status,current_stage,due_at,created_at")
    .eq("requester_id", ctx.userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapRequest);
}
