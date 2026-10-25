import { enrollmentResult, enrollmentGpaCode } from "@/lib/enrollment-result";
/**
 * Bulk import/export server logic.
 *
 * Staff-only. Every commit re-validates each raw row with the same Zod schemas
 * the browser previewed (`@/lib/bulk`) — the preview is advisory, the server
 * is authoritative. Rows are committed one at a time so a bad row never aborts
 * a good one; each failure is returned with its 1-based line number.
 *
 * Imports reuse the existing write paths wherever they exist:
 * - enrollments go through `enrollStudent` so capacity, prerequisite and
 *   billing triggers fire exactly as they do for a single enrolment;
 * - student accounts are created through the Auth admin API, so the
 *   `handle_new_user` trigger still provisions profile + student role.
 *
 * Every import and export is recorded in `fee_export_log` (action `import` /
 * `csv_export`, scope `students` | `courses` | `enrollments` | `roster` |
 * `gradebook`) so "who moved bulk data in or out" is answerable from one
 * audit trail.
 */
import {
  ApplicationImportRow,
  checkRow,
  CourseImportRow,
  EnrollmentImportRow,
  StudentImportRow,
  type BulkCommitSummary,
  type BulkRowResult,
  type CourseImportValue,
  type EnrollmentImportValue,
  type StudentImportValue,
} from "@/lib/bulk";
import { enrollStudent } from "@/lib/curriculum.server";
import { PriorCertificateLevel } from "@/lib/admissions-crm.schemas";
import { isTeachingRole } from "@/lib/roles";

type Ctx = { supabase: any; userId: string };

const STAFF_ROLES = ["staff", "registrar", "super_admin", "dean", "department_head"];

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r: { role: string }) => r.role as string);
}

async function requireStaff(ctx: Ctx) {
  const roles = await rolesOf(ctx);
  if (!STAFF_ROLES.some((r) => roles.includes(r))) throw new Error("forbidden");
}

async function writeAudit(
  ctx: Ctx,
  action: string,
  entity: string,
  metadata: Record<string, unknown>,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    actor_id: ctx.userId,
    action,
    entity,
    entity_id: null,
    metadata: metadata as never,
  });
}

async function logBulkEvent(
  ctx: Ctx,
  input: {
    action: "import" | "csv_export";
    scope: "students" | "courses" | "enrollments" | "roster" | "gradebook";
    documentCount: number;
    succeededCount: number;
    failedCount: number;
    filters?: Record<string, string | number | boolean | null>;
    detail?: string;
  },
) {
  await ctx.supabase.from("fee_export_log").insert({
    actor_id: ctx.userId,
    action: input.action,
    scope: input.scope,
    filters: input.filters ?? {},
    document_ids: [],
    document_numbers: [],
    document_count: input.documentCount,
    succeeded_count: input.succeededCount,
    failed_count: input.failedCount,
    status: input.failedCount === 0 ? "success" : input.succeededCount === 0 ? "failed" : "partial",
    detail: input.detail ?? null,
  });
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 200);
  return String(error).slice(0, 200);
}

/* ------------------------------------------------------------------ *
 * Students
 * ------------------------------------------------------------------ */

export async function commitStudents(ctx: Ctx, rawRows: unknown[]): Promise<BulkCommitSummary> {
  await requireStaff(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const rows = rawRows.map((raw, i) => ({ line: i + 1, check: checkRow(StudentImportRow, raw) }));
  const valid = rows.filter(
    (r): r is { line: number; check: { ok: true; value: StudentImportValue } } => r.check.ok,
  );

  const codes = [...new Set(valid.map((r) => r.check.value.program_code))];
  const { data: programs } = await ctx.supabase
    .from("programs")
    .select("id, code")
    .in("code", codes.length > 0 ? codes : ["__none__"]);
  const programByCode = new Map<string, string>(
    (programs ?? []).map((p: any) => [p.code as string, p.id as string] as [string, string]),
  );

  const results: BulkRowResult[] = [];
  for (const { line, check } of rows) {
    if (!check.ok) {
      results.push({ row: line, ok: false, error: check.errors.join("; ") });
      continue;
    }
    const row = check.value;
    try {
      const programId = programByCode.get(row.program_code);
      if (!programId) throw new Error(`program_not_found: ${row.program_code}`);

      const { data: existing } = await ctx.supabase
        .from("profiles")
        .select("id")
        .eq("email", row.email)
        .maybeSingle();
      if (existing) throw new Error("email_exists");

      // Random single-use password: the account confirms via email and then
      // sets its own password; nothing guessable is ever emailed or logged.
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: row.email,
        password: `${crypto.randomUUID()}Aa1!`,
        user_metadata: {
          full_name_en: row.full_name_en,
          full_name_ar: row.full_name_ar ?? null,
        },
      });
      if (createErr || !created.user) {
        throw new Error(createErr?.message ?? "create_user_failed");
      }
      const userId = created.user.id;

      const { error: studentErr } = await supabaseAdmin.from("students").insert({
        user_id: userId,
        student_number: row.student_number,
        program_id: programId,
        admission_status: "final_accept",
        nationality: row.nationality ?? null,
        academic_stage: row.academic_stage ?? null,
      });
      if (studentErr) {
        // No orphan accounts: roll the auth user back if the record fails.
        await supabaseAdmin.auth.admin.deleteUser(userId);
        throw new Error(studentErr.message);
      }

      if (row.phone) {
        await supabaseAdmin.from("profiles").update({ phone: row.phone }).eq("id", userId);
      }
      results.push({ row: line, ok: true });
    } catch (error) {
      results.push({ row: line, ok: false, error: errorMessage(error) });
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  await writeAudit(ctx, "bulk_import.students", "students", {
    total: rawRows.length,
    succeeded,
    failed: rawRows.length - succeeded,
  });
  await logBulkEvent(ctx, {
    action: "import",
    scope: "students",
    documentCount: rawRows.length,
    succeededCount: succeeded,
    failedCount: rawRows.length - succeeded,
  });
  return { results, succeeded, failed: rawRows.length - succeeded };
}

/* ------------------------------------------------------------------ *
 * Courses
 * ------------------------------------------------------------------ */

export async function commitCourses(ctx: Ctx, rawRows: unknown[]): Promise<BulkCommitSummary> {
  await requireStaff(ctx);

  const rows = rawRows.map((raw, i) => ({ line: i + 1, check: checkRow(CourseImportRow, raw) }));
  const valid = rows.filter(
    (r): r is { line: number; check: { ok: true; value: CourseImportValue } } => r.check.ok,
  );

  const codes = [...new Set(valid.map((r) => r.check.value.program_code).filter(Boolean))];
  const { data: programs } = await ctx.supabase
    .from("programs")
    .select("id, code")
    .in("code", codes.length > 0 ? (codes as string[]) : ["__none__"]);
  const programByCode = new Map<string, string>(
    (programs ?? []).map((p: any) => [p.code as string, p.id as string] as [string, string]),
  );

  const results: BulkRowResult[] = [];
  for (const { line, check } of rows) {
    if (!check.ok) {
      results.push({ row: line, ok: false, error: check.errors.join("; ") });
      continue;
    }
    const row = check.value;
    try {
      let programId: string | null = null;
      if (row.program_code) {
        programId = programByCode.get(row.program_code) ?? null;
        if (!programId) throw new Error(`program_not_found: ${row.program_code}`);
      }
      const { error } = await ctx.supabase.from("courses").insert({
        code: row.code,
        title_en: row.title_en,
        title_ar: row.title_ar,
        credits: row.credits,
        program_id: programId,
        description_en: row.description_en ?? null,
        description_ar: row.description_ar ?? null,
      });
      if (error) throw error;
      results.push({ row: line, ok: true });
    } catch (error) {
      results.push({ row: line, ok: false, error: errorMessage(error) });
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  await writeAudit(ctx, "bulk_import.courses", "courses", {
    total: rawRows.length,
    succeeded,
    failed: rawRows.length - succeeded,
  });
  await logBulkEvent(ctx, {
    action: "import",
    scope: "courses",
    documentCount: rawRows.length,
    succeededCount: succeeded,
    failedCount: rawRows.length - succeeded,
  });
  return { results, succeeded, failed: rawRows.length - succeeded };
}

/* ------------------------------------------------------------------ *
 * Enrollments
 * ------------------------------------------------------------------ */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function commitEnrollments(ctx: Ctx, rawRows: unknown[]): Promise<BulkCommitSummary> {
  await requireStaff(ctx);

  const rows = rawRows.map((raw, i) => ({
    line: i + 1,
    check: checkRow(EnrollmentImportRow, raw),
  }));
  const valid = rows.filter(
    (r): r is { line: number; check: { ok: true; value: EnrollmentImportValue } } => r.check.ok,
  );

  const studentNumbers = [...new Set(valid.map((r) => r.check.value.student_number))];
  const courseCodes = [...new Set(valid.map((r) => r.check.value.course_code))];

  const [studentsRes, coursesRes, termsRes] = await Promise.all([
    ctx.supabase
      .from("students")
      .select("id, student_number")
      .in("student_number", studentNumbers.length > 0 ? studentNumbers : ["__none__"]),
    ctx.supabase
      .from("courses")
      .select("id, code")
      .in("code", courseCodes.length > 0 ? courseCodes : ["__none__"]),
    ctx.supabase.from("academic_terms").select("id, name_en, name_ar"),
  ]);

  const studentByNumber = new Map<string, string>(
    (studentsRes.data ?? []).map(
      (s: any) => [s.student_number as string, s.id as string] as [string, string],
    ),
  );
  const courseByCode = new Map<string, string>(
    (coursesRes.data ?? []).map((c: any) => [c.code as string, c.id as string] as [string, string]),
  );
  const termIdOf = (value: string): string | null => {
    if (UUID_RE.test(value)) return value;
    const wanted = value.trim().toLowerCase();
    const term = (termsRes.data ?? []).find(
      (t: any) =>
        String(t.name_en).toLowerCase() === wanted || String(t.name_ar).trim() === value.trim(),
    );
    return term ? (term.id as string) : null;
  };

  const results: BulkRowResult[] = [];
  for (const { line, check } of rows) {
    if (!check.ok) {
      results.push({ row: line, ok: false, error: check.errors.join("; ") });
      continue;
    }
    const row = check.value;
    try {
      const studentId = studentByNumber.get(row.student_number);
      if (!studentId) throw new Error(`student_not_found: ${row.student_number}`);
      const courseId = courseByCode.get(row.course_code);
      if (!courseId) throw new Error(`course_not_found: ${row.course_code}`);
      const termId = termIdOf(row.term);
      if (!termId) throw new Error(`term_not_found: ${row.term}`);

      await enrollStudent(ctx, {
        studentId,
        courseId,
        termId,
        override: row.override,
        overrideReason: row.override_reason ?? null,
      });
      results.push({ row: line, ok: true });
    } catch (error) {
      results.push({ row: line, ok: false, error: errorMessage(error) });
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  await writeAudit(ctx, "bulk_import.enrollments", "enrollments", {
    total: rawRows.length,
    succeeded,
    failed: rawRows.length - succeeded,
  });
  await logBulkEvent(ctx, {
    action: "import",
    scope: "enrollments",
    documentCount: rawRows.length,
    succeededCount: succeeded,
    failedCount: rawRows.length - succeeded,
  });
  return { results, succeeded, failed: rawRows.length - succeeded };
}

/* ------------------------------------------------------------------ *
 * Roster & gradebook export
 * ------------------------------------------------------------------ */

async function canExportCourse(ctx: Ctx, courseId: string, termId: string): Promise<void> {
  const roles = await rolesOf(ctx);
  if (STAFF_ROLES.some((r) => roles.includes(r))) return;
  if (isTeachingRole(roles)) {
    const { data } = await ctx.supabase
      .from("course_instructors")
      .select("id")
      .eq("course_id", courseId)
      .eq("teacher_id", ctx.userId)
      .or(`term_id.eq.${termId},term_id.is.null`)
      .limit(1);
    if (data && data.length > 0) return;
  }
  throw new Error("forbidden");
}

type RosterRow = {
  student_number: string;
  full_name_en: string;
  full_name_ar: string;
  grade: number | null;
  grade_letter: string | null;
  grade_code: string | null;
  computed_total: number | null;
  final_released: boolean;
};

async function rosterBase(ctx: Ctx, courseId: string, termId: string): Promise<RosterRow[]> {
  const { data: enrollments, error } = await ctx.supabase
    .from("enrollments")
    .select(
      "id, grade, grade_letter, grade_code, computed_total, final_released, students(id, student_number, user_id),enrollment_marks(*)",
    )
    .eq("course_id", courseId)
    .eq("term_id", termId)
    .order("created_at");
  if (error) throw error;

  const userIds = (enrollments ?? [])
    .map((e: any) => e.students?.user_id)
    .filter(Boolean) as string[];
  const { data: profiles } =
    userIds.length > 0
      ? await ctx.supabase
          .from("profiles")
          .select("id, full_name_en, full_name_ar")
          .in("id", userIds)
      : { data: [] };
  // RLS may hide profiles from a teacher; the export still works, names blank.
  const nameByUser = new Map<string, { en: string | null; ar: string | null }>(
    (profiles ?? []).map(
      (p: any) =>
        [
          p.id as string,
          {
            en: (p.full_name_en as string | null) ?? null,
            ar: (p.full_name_ar as string | null) ?? null,
          },
        ] as [string, { en: string | null; ar: string | null }],
    ),
  );

  return (enrollments ?? []).map(enrollmentResult).map((e: any): RosterRow => {
    const names = nameByUser.get(e.students?.user_id) ?? { en: null, ar: null };
    return {
      student_number: e.students?.student_number ?? "",
      full_name_en: names.en ?? "",
      full_name_ar: names.ar ?? "",
      grade: e.grade ?? null,
      grade_letter: e.grade_letter ?? null,
      grade_code: e.grade_code ?? null,
      computed_total: e.computed_total ?? null,
      final_released: Boolean(e.final_released),
    };
  });
}

export async function courseRoster(ctx: Ctx, courseId: string, termId: string) {
  await canExportCourse(ctx, courseId, termId);
  const rows = await rosterBase(ctx, courseId, termId);
  await logBulkEvent(ctx, {
    action: "csv_export",
    scope: "roster",
    documentCount: rows.length,
    succeededCount: rows.length,
    failedCount: 0,
    filters: { courseId, termId },
  });
  return rows.map((r) => ({
    studentNumber: r.student_number,
    fullNameEn: r.full_name_en,
    fullNameAr: r.full_name_ar,
  }));
}

export async function courseGradebook(ctx: Ctx, courseId: string, termId: string) {
  await canExportCourse(ctx, courseId, termId);
  const rows = await rosterBase(ctx, courseId, termId);
  await logBulkEvent(ctx, {
    action: "csv_export",
    scope: "gradebook",
    documentCount: rows.length,
    succeededCount: rows.length,
    failedCount: 0,
    filters: { courseId, termId },
  });
  return rows;
}

/** Terms + courses the caller may export from (staff: all; teacher: assigned). */
export async function exportTargets(ctx: Ctx) {
  const roles = await rolesOf(ctx);
  const isStaff = STAFF_ROLES.some((r) => roles.includes(r));
  const isTeacher = isTeachingRole(roles);
  if (!isStaff && !isTeacher) throw new Error("forbidden");

  const { data: terms } = await ctx.supabase
    .from("academic_terms")
    .select("id, name_en, name_ar, is_active")
    .order("start_date", { ascending: false });

  let courseQuery = ctx.supabase
    .from("courses")
    .select("id, code, title_en, title_ar")
    .order("code")
    .limit(500);

  if (!isStaff) {
    const { data: assigned } = await ctx.supabase
      .from("course_instructors")
      .select("course_id")
      .eq("teacher_id", ctx.userId);
    const ids = [...new Set((assigned ?? []).map((a: any) => a.course_id as string))];
    if (ids.length === 0) {
      return { terms: terms ?? [], courses: [] };
    }
    courseQuery = courseQuery.in("id", ids);
  }
  const { data: courses } = await courseQuery;
  return { terms: terms ?? [], courses: courses ?? [] };
}

/* ------------------------------------------------------------------ *
 * Admission applications
 * ------------------------------------------------------------------ */

/**
 * Imports leads into `admissions` through the same `createApplication` path the
 * forms use, so numbering, the submission timestamp and the guardian-consent
 * trigger behave identically. No account and no student row is created.
 *
 * Only `audit_log` records this run: `fee_export_log.scope` has no
 * `applications` value, and widening a finance constraint is not this feature's
 * business.
 */
export async function commitApplications(ctx: Ctx, rawRows: unknown[]): Promise<BulkCommitSummary> {
  await requireStaff(ctx);
  const { createApplication } = await import("@/lib/admissions-crm.server");

  const results: BulkRowResult[] = [];
  for (let i = 0; i < rawRows.length; i += 1) {
    const line = i + 1;
    const check = checkRow(ApplicationImportRow, rawRows[i]);
    if (!check.ok) {
      results.push({ row: line, ok: false, error: check.errors.join("; ") });
      continue;
    }
    const row = check.value;
    try {
      const level = PriorCertificateLevel.safeParse(row.prior_certificate_level);
      await createApplication(
        {
          applicantFullName: row.applicant_full_name,
          applicantEmail: row.applicant_email,
          applicantPhone: row.applicant_phone,
          dateOfBirth: row.date_of_birth ?? null,
          gender: (row.gender ?? null) as "male" | "female" | "other" | null,
          nationality: row.nationality ?? null,
          passportNo: row.passport_no ?? null,
          priorCertificateLevel: level.success ? level.data : null,
          guardianFullName: row.guardian_full_name ?? null,
          guardianRelation: row.guardian_relation ?? null,
          guardianPhone: row.guardian_phone ?? null,
          // The tick is implicit in a staff-run import of a signed paper form.
          guardianConsent: Boolean(row.guardian_full_name && row.guardian_phone),
          notes: row.notes ?? null,
        } as never,
        { source: "staff", createdBy: ctx.userId },
      );
      results.push({ row: line, ok: true });
    } catch (error) {
      results.push({ row: line, ok: false, error: errorMessage(error) });
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  await writeAudit(ctx, "bulk_import.applications", "admissions", {
    total: rawRows.length,
    succeeded,
    failed: rawRows.length - succeeded,
  });
  return { results, succeeded, failed: rawRows.length - succeeded };
}
