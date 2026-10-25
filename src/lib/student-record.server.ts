import { enrollmentResult, enrollmentGpaCode } from "@/lib/enrollment-result";
/**
 * Single-student record assembly.
 *
 * The student detail page needs data from six domains at once (identity,
 * academics, attendance, finance, requests, admission). Fetching that from the
 * browser means a dozen round trips and a dozen chances to leak another
 * student's row, so it is assembled here behind one role check.
 */
import { gpa } from "@/lib/grading";
import { isTeachingRole } from "@/lib/roles";

type Ctx = { supabase: any; userId: string };

export type StudentRecord = {
  student: any;
  profile: any;
  academic: {
    terms: Array<{
      term: any;
      enrollments: any[];
      termGpa: number | null;
      credits: number;
    }>;
    cumulative: { gpa: number | null; attemptedCredits: number; earnedCredits: number };
  };
  attendance: { rows: any[]; breaches: number };
  finance: {
    balance: any;
    invoices: any[];
    payments: any[];
  };
  requests: any[];
  admission: any;
  documents: any[];
  canEdit: boolean;
};

/** Caller may see the full record if it is their own, or they hold a staff role. */
export async function resolveAccess(ctx: Ctx, studentId: string) {
  const { data: roleRows } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId);
  const roles = (roleRows ?? []).map((r: any) => r.role as string);
  const isStaff = ["staff", "registrar", "super_admin", "dean", "department_head"].some((r) =>
    roles.includes(r),
  );
  const isTeacher = isTeachingRole(roles);

  const { data: student } = await ctx.supabase
    .from("students")
    .select("id,user_id")
    .eq("id", studentId)
    .maybeSingle();

  const isSelf = !!student && student.user_id === ctx.userId;
  return {
    roles,
    isStaff,
    isTeacher,
    isSelf,
    allowed: isStaff || isSelf || isTeacher,
    canEdit: isStaff,
  };
}

function gpaOf(rows: any[]) {
  return gpa(
    rows
      .filter((e) => e.final_released)
      .map((e) => ({
        credits: e.courses?.credits ?? 3,
        letter: e.grade_letter ?? null,
        code: enrollmentGpaCode(e) ?? null,
        grade: e.grade ?? null,
      })) as never,
  );
}

export async function buildStudentRecord(
  ctx: Ctx,
  studentId: string,
  canEdit: boolean,
): Promise<StudentRecord> {
  const [
    studentRes,
    enrolRes,
    termsRes,
    attRes,
    balanceRes,
    invRes,
    payRes,
    reqRes,
    admRes,
    docRes,
  ] = await Promise.all([
    ctx.supabase
      .from("students")
      .select(
        "id,user_id,student_number,program_id,admission_status,nationality,academic_stage,enrolled_at,created_at,programs(id,name_ar,name_en,code,faculties(name_ar,name_en))",
      )
      .eq("id", studentId)
      .maybeSingle(),
    ctx.supabase
      .from("enrollments")
      .select(
        "id,term_id,course_id,grade,grade_letter,grade_code,computed_total,final_released,created_at,courses(id,code,title_ar,title_en,credits),enrollment_marks(*)",
      )
      .eq("student_id", studentId),
    ctx.supabase
      .from("academic_terms")
      .select("id,name_ar,name_en,start_date,end_date,is_active")
      .order("start_date"),
    ctx.supabase
      .from("course_attendance_summary")
      .select(
        "id,course_id,total_sessions,attended,absences,late_count,excused_count,absence_rate,meets_threshold,courses(code,title_ar,title_en)",
      )
      .eq("student_id", studentId),
    ctx.supabase
      .from("student_balances")
      .select("outstanding_balance,paid_amount,credit_amount,currency,last_computed_at")
      .eq("student_id", studentId)
      .maybeSingle(),
    ctx.supabase
      .from("invoices")
      .select(
        "id,invoice_number,status,currency,total_amount,paid_amount,discount_amount,issued_at,due_at,term_id",
      )
      .eq("student_id", studentId)
      .order("issued_at", { ascending: false }),
    ctx.supabase
      .from("payment_records")
      .select("id,amount,currency,payment_method,status,payment_date,invoice_id")
      .eq("student_id", studentId)
      .order("payment_date", { ascending: false })
      .limit(20),
    ctx.supabase
      .from("requests")
      .select("id,type,status,current_stage,title,due_at,created_at,updated_at")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false }),
    ctx.supabase
      .from("admissions")
      .select("id,status,decision_date,notes,created_at")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false })
      .maybeSingle(),
    ctx.supabase
      .from("student_documents")
      .select("id,kind,title,file_path,created_at")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false }),
  ]);

  const student = studentRes.data;
  if (!student) return null as never;

  const { data: profile } = await ctx.supabase
    .from("profiles")
    .select("id,email,full_name_ar,full_name_en,phone,avatar_url,locale")
    .eq("id", student.user_id)
    .maybeSingle();

  const enrollments = (enrolRes.data ?? []).map(enrollmentResult);
  const terms = (termsRes.data ?? [])
    .map((term: any) => {
      const rows = enrollments.filter((e: any) => e.term_id === term.id);
      const g = gpaOf(rows);
      return {
        term,
        enrollments: rows,
        termGpa: g.gpa,
        credits: rows.reduce((a: number, e: any) => a + (e.courses?.credits ?? 0), 0),
      };
    })
    .filter((t: any) => t.enrollments.length > 0)
    .reverse();

  const cum = gpaOf(enrollments);
  const attendance = attRes.data ?? [];

  return {
    student,
    profile: profile ?? null,
    academic: {
      terms,
      cumulative: {
        gpa: cum.gpa,
        attemptedCredits: (cum as any).attemptedCredits ?? 0,
        earnedCredits: (cum as any).earnedCredits ?? 0,
      },
    },
    attendance: {
      rows: attendance,
      breaches: attendance.filter((a: any) => !a.meets_threshold).length,
    },
    finance: {
      balance: balanceRes.data ?? null,
      invoices: invRes.data ?? [],
      payments: payRes.data ?? [],
    },
    requests: reqRes.data ?? [],
    admission: admRes.data ?? null,
    documents: docRes.data ?? [],
    canEdit,
  };
}
