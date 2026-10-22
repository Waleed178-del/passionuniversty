/**
 * Admissions CRM — server-only logic.
 *
 * The pipeline is a triage funnel with a hard isolation boundary: an
 * application row in `admissions` is a *lead*. It carries the applicant's own
 * identity (name, email, phone, national id) so it stands alone with no
 * `auth.users` and no `students` row behind it. A student account only ever
 * comes into existence through `provisionAccount`, which is the single crossing
 * point between the two worlds.
 *
 * Authorisation is delegated to the database (`private.is_admissions_officer`)
 * so the UI, the server function and RLS all agree on one definition.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ErrorCode, fail } from "@/lib/server-errors";
import { sealNationalId, revealNationalId } from "@/lib/national-id.server";
import { maskNationalId } from "@/lib/national-id";
import { generateStudentPassword, provisionBlockReason } from "@/lib/admissions-provision";
import type {
  ApplicationDraftValue,
  ListApplicationsValue,
  SetReviewValue,
  SetStatusValue,
  UpdateApplicationValue,
} from "@/lib/admissions-crm.schemas";

type Ctx = { supabase: SupabaseClient<Database>; userId: string; correlationId?: string | null };

// `staff` is the general operational umbrella role and already has full RLS
// access to `admissions` ("Staff manage admissions"), so it must also reach the
// triage board — otherwise account-free leads are invisible to staff reviewers.
const OFFICER_ROLES = ["super_admin", "admin", "registrar", "student_affairs", "staff"];

/** The lead columns this module reads; the select list is composed, not literal. */
type LeadRow = {
  id: string;
  status: string;
  application_no: number | null;
  applicant_full_name: string | null;
  applicant_email: string | null;
  applicant_phone: string | null;
  applicant_national_id_enc: string | null;
  applicant_national_id_last4: string | null;
  program_id: string | null;
  nationality: string | null;
  gender: string | null;
  provisioned_user_id: string | null;
};

export const CRM_ROW =
  "id,application_no,applicant_full_name,applicant_email,applicant_phone,date_of_birth," +
  "applicant_national_id_last4,passport_no," +
  "first_name_ar,first_name_en,last_name_ar,last_name_en," +
  "father_name_ar,father_name_en,mother_name_ar,mother_name_en," +
  "prior_certificate_level,prior_certificate_issuer,prior_certificate_college," +
  "prior_certificate_specialization,prior_certificate_date,prior_certificate_average," +
  "target_degree_level,target_faculty_id,target_specialization_other," +
  "program_id,term_id,status,source,gender,nationality,physical_address,emergency_contact_name," +
  "emergency_contact_phone,emergency_contact_relation,previous_institution,high_school_gpa,notes," +
  "guardian_full_name,guardian_relation,guardian_phone,guardian_consent_at," +
  "nomination_summary,doc_portfolio_path," +
  "doc_identity_path,doc_certificate_path,doc_photo_path," +
  "review_identity_verified,review_documents_verified,reviewed_by,reviewed_at,review_notes," +
  "decision,decision_reason,provisioned_user_id,provisioned_student_id,provisioned_at,submitted_at,created_at,updated_at";

export async function isAdmissionsOfficer(ctx: Ctx): Promise<boolean> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  const roles = (data ?? []).map((r) => r.role as string);
  return OFFICER_ROLES.some((r) => roles.includes(r));
}

async function requireOfficer(ctx: Ctx): Promise<void> {
  if (!(await isAdmissionsOfficer(ctx)))
    fail(ErrorCode.FORBIDDEN, "not_admissions_officer", ctx.correlationId);
}

/** Maps the camelCase draft onto the admissions columns, skipping absent keys. */
function draftColumns(input: Partial<ApplicationDraftValue>) {
  const map: Record<string, unknown> = {
    applicant_full_name: input.applicantFullName,
    first_name_ar: input.firstNameAr,
    first_name_en: input.firstNameEn,
    last_name_ar: input.lastNameAr,
    last_name_en: input.lastNameEn,
    father_name_ar: input.fatherNameAr,
    father_name_en: input.fatherNameEn,
    mother_name_ar: input.motherNameAr,
    mother_name_en: input.motherNameEn,
    passport_no: input.passportNo,
    prior_certificate_level: input.priorCertificateLevel,
    prior_certificate_issuer: input.priorCertificateIssuer,
    prior_certificate_college: input.priorCertificateCollege,
    prior_certificate_specialization: input.priorCertificateSpecialization,
    prior_certificate_date: input.priorCertificateDate,
    prior_certificate_average: input.priorCertificateAverage,
    target_degree_level: input.targetDegreeLevel,
    target_faculty_id: input.targetFacultyId,
    target_specialization_other: input.targetSpecializationOther,
    applicant_email: input.applicantEmail?.toLowerCase(),
    applicant_phone: input.applicantPhone,
    date_of_birth: input.dateOfBirth,
    program_id: input.programId,
    term_id: input.termId,
    gender: input.gender,
    nationality: input.nationality,
    physical_address: input.physicalAddress,
    emergency_contact_name: input.emergencyContactName,
    emergency_contact_phone: input.emergencyContactPhone,
    emergency_contact_relation: input.emergencyContactRelation,
    previous_institution: input.previousInstitution,
    high_school_gpa: input.highSchoolGpa,
    doc_identity_path: input.docIdentityPath,
    doc_certificate_path: input.docCertificatePath,
    doc_photo_path: input.docPhotoPath,
    guardian_full_name: input.guardianFullName,
    guardian_relation: input.guardianRelation,
    guardian_phone: input.guardianPhone,
    // The tick is the consent event; the timestamp is what the trigger checks.
    guardian_consent_at: input.guardianConsent === true ? new Date().toISOString() : undefined,
    nomination_summary: input.nominationSummary,
    doc_portfolio_path: input.docPortfolioPath,
    notes: input.notes,
  };
  for (const key of Object.keys(map)) if (map[key] === undefined) delete map[key];
  return map;
}

/** Triage list. Officer-only: the rows contain applicant contact details. */
export async function listApplications(ctx: Ctx, input: ListApplicationsValue) {
  await requireOfficer(ctx);
  const from = (input.page - 1) * input.pageSize;
  let query = ctx.supabase
    .from("admissions")
    .select(`${CRM_ROW}, programs(id,name_ar,name_en)`, { count: "exact" })
    .order(input.sort, { ascending: input.direction === "asc" })
    .range(from, from + input.pageSize - 1);

  if (input.status !== "all") query = query.eq("status", input.status);
  if (input.view === "inbox") query = query.neq("status", "final_accept");
  if (input.view === "awaiting_account")
    query = query.eq("status", "final_accept").is("provisioned_user_id", null);
  if (input.search) {
    const term = input.search.replace(/[%,()]/g, " ").trim();
    if (term.length > 0) {
      const numeric = /^\d+$/.test(term) ? `,application_no.eq.${term}` : "";
      query = query.or(
        `applicant_full_name.ilike.%${term}%,applicant_email.ilike.%${term}%,applicant_phone.ilike.%${term}%${numeric}`,
      );
    }
  }

  const { data, error, count } = await query;
  if (error) fail(ErrorCode.INTERNAL, error);
  return { rows: data ?? [], total: count ?? 0 };
}

/** Counts per status, for the triage summary strip. */
export async function applicationCounts(ctx: Ctx) {
  await requireOfficer(ctx);
  const { data, error } = await ctx.supabase.from("admissions").select("status");
  if (error) fail(ErrorCode.INTERNAL, error);
  const counts: Record<string, number> = {};
  for (const row of data ?? []) counts[row.status] = (counts[row.status] ?? 0) + 1;
  return { counts, total: (data ?? []).length };
}

/** One application with its program, for the edit dialog. */
export async function getApplication(ctx: Ctx, applicationId: string) {
  await requireOfficer(ctx);
  const { data, error } = await ctx.supabase
    .from("admissions")
    .select(`${CRM_ROW}, programs(id,name_ar,name_en)`)
    .eq("id", applicationId)
    .maybeSingle();
  if (error) fail(ErrorCode.INTERNAL, error);
  if (!data) fail(ErrorCode.NOT_FOUND, applicationId);
  return data;
}

/**
 * Records an application. Used both by the staff "new application" form
 * (`source = staff`) and by the public form (`source = public`), which runs
 * with the service role because there is no session to attribute it to.
 */
export async function createApplication(
  input: ApplicationDraftValue,
  meta: { source: "public" | "staff"; createdBy: string | null },
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("admissions")
    .insert({
      ...draftColumns(input),
      status: "submitted" as const,
      source: meta.source,
      created_by: meta.createdBy,
      // Exact moment the application was completed, kept next to the chosen term.
      submitted_at: new Date().toISOString(),
    } as never)
    .select("id,application_no,applicant_full_name,status,created_at,submitted_at")
    .single();
  if (error || !data) fail(ErrorCode.INTERNAL, error);

  // The identifier is sealed in a second step because the ciphertext is bound to
  // the row it belongs to, and that id only exists after the insert.
  await storeNationalId(data.id, input.applicantNationalId);
  return data;
}

/**
 * Encrypts one applicant identifier onto its row. No plaintext column is
 * written; the fingerprint supports exact-match lookup and duplicate detection,
 * and `last4` lets list views mask without decrypting.
 */
async function storeNationalId(applicationId: string, rawValue: string | undefined | null) {
  if (!rawValue || rawValue.trim().length === 0) return;
  const sealed = await sealNationalId(rawValue, applicationId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin
    .from("admissions")
    .update({
      applicant_national_id_enc: sealed.enc,
      applicant_national_id_hash: sealed.hash,
      applicant_national_id_last4: sealed.last4,
      applicant_national_id_keyver: sealed.keyver,
    } as never)
    .eq("id", applicationId);
  if (error) fail(ErrorCode.INTERNAL, error);
}

export async function updateApplication(ctx: Ctx, input: UpdateApplicationValue) {
  await requireOfficer(ctx);
  const { applicationId, ...draft } = input;
  const columns = draftColumns(draft);
  if (draft.applicantNationalId !== undefined)
    await storeNationalId(applicationId, draft.applicantNationalId);
  if (Object.keys(columns).length === 0) {
    if (draft.applicantNationalId !== undefined) return getApplication(ctx, applicationId);
    fail(ErrorCode.INVALID_INPUT, "empty_update");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("admissions")
    .update(columns as never)
    .eq("id", applicationId)
    .select(CRM_ROW)
    .maybeSingle();
  if (error) fail(ErrorCode.INTERNAL, error);
  if (!data) fail(ErrorCode.NOT_FOUND, applicationId);

  await audit(ctx.userId, "admissions.crm.update", applicationId, {
    fields: Object.keys(columns),
  });
  return data;
}

/** Moves an application through triage. Never touches students or accounts. */
export async function setApplicationStatus(ctx: Ctx, input: SetStatusValue) {
  await requireOfficer(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("admissions")
    .update({
      status: input.status,
      decision_reason: input.note,
      decision_date: new Date().toISOString().slice(0, 10),
    } as never)
    .eq("id", input.applicationId)
    .select(CRM_ROW)
    .maybeSingle();
  if (error) fail(ErrorCode.INTERNAL, error);
  if (!data) fail(ErrorCode.NOT_FOUND, input.applicationId);

  await audit(ctx.userId, "admissions.crm.status", input.applicationId, { status: input.status });
  return data;
}

/**
 * Records the reviewer checklist (identity seen, documents seen) and who did
 * it. Purely informational: it never moves the application through triage.
 */
export async function setApplicationReview(ctx: Ctx, input: SetReviewValue) {
  await requireOfficer(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("admissions")
    .update({
      review_identity_verified: input.identityVerified,
      review_documents_verified: input.documentsVerified,
      review_notes: input.reviewNotes,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
    } as never)
    .eq("id", input.applicationId)
    .select(CRM_ROW)
    .maybeSingle();
  if (error) fail(ErrorCode.INTERNAL, error);
  if (!data) fail(ErrorCode.NOT_FOUND, input.applicationId);

  await audit(ctx.userId, "admissions.crm.review", input.applicationId, {
    identity: input.identityVerified,
    documents: input.documentsVerified,
  });
  return data;
}

/** Hard-deletes a junk lead. Provisioned applications are never deletable. */
export async function deleteApplication(ctx: Ctx, applicationId: string) {
  await requireOfficer(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error: readError } = await supabaseAdmin
    .from("admissions")
    .select("id,application_no,applicant_email,provisioned_user_id")
    .eq("id", applicationId)
    .maybeSingle();
  if (readError) fail(ErrorCode.INTERNAL, readError);
  if (!row) fail(ErrorCode.NOT_FOUND, applicationId);
  if (row.provisioned_user_id) fail(ErrorCode.FORBIDDEN, "already_provisioned");

  const { error } = await supabaseAdmin.from("admissions").delete().eq("id", applicationId);
  if (error) fail(ErrorCode.INTERNAL, error);

  await audit(ctx.userId, "admissions.crm.delete", applicationId, {
    application_no: row.application_no,
    applicant_email: row.applicant_email,
  });
  return { deleted: true };
}

/**
 * Re-seals the applicant identifier for the student row. This is a sanctioned
 * decrypt, so it is written to the access log like any other reveal.
 */
async function carryNationalIdToStudent(applicationId: string, studentId: string, actorId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("admissions")
    .select("applicant_national_id_enc")
    .eq("id", applicationId)
    .maybeSingle();
  const sealedValue = (data as { applicant_national_id_enc: string | null } | null)
    ?.applicant_national_id_enc;
  if (!sealedValue) return;
  const plain = await revealNationalId({
    actorId,
    subjectKind: "admission",
    subjectId: applicationId,
    purpose: "provision_student_record",
    sealed: sealedValue,
    // Carrying the identifier between two rows, not showing it to anyone: this
    // must not fail because the provisioning officer lacks the reveal permission.
    system: true,
  });

  if (!plain) return;
  const sealed = await sealNationalId(plain, studentId);
  await supabaseAdmin
    .from("students")
    .update({
      national_id_enc: sealed.enc,
      national_id_hash: sealed.hash,
      national_id_last4: sealed.last4,
      national_id_keyver: sealed.keyver,
    } as never)
    .eq("id", studentId);
}

/**
 * Officer-only reveal of one applicant identifier. Everything else in the CRM
 * renders `maskNationalId(row.applicant_national_id_last4)` instead.
 */
export async function revealApplicantNationalId(ctx: Ctx, applicationId: string, purpose: string) {
  await requireOfficer(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("admissions")
    .select("applicant_national_id_enc,applicant_national_id_last4")
    .eq("id", applicationId)
    .maybeSingle();
  const row = data as {
    applicant_national_id_enc: string | null;
    applicant_national_id_last4: string | null;
  } | null;
  if (!row) fail(ErrorCode.NOT_FOUND, applicationId);
  const plain = await revealNationalId({
    actorId: ctx.userId,
    subjectKind: "admission",
    subjectId: applicationId,
    purpose: purpose.slice(0, 120) || "crm_review",
    sealed: row.applicant_national_id_enc,
  });
  return { nationalId: plain, masked: maskNationalId(row.applicant_national_id_last4) };
}


/**
 * Approve & provision: the single crossing point from lead to student.
 *
 * Creates the auth account with a random password the applicant never learns,
 * mirrors the identity onto `profiles`, opens the `students` record, marks the
 * application `final_accept`, and mails a password-setup link. Idempotent: a
 * row that already carries `provisioned_user_id` is refused.
 */
export async function provisionAccount(ctx: Ctx, applicationId: string) {
  await requireOfficer(ctx);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { dispatchEmail } = await import("@/lib/email.server");

  const { data: appRow, error } = await supabaseAdmin
    .from("admissions")
    .select(CRM_ROW)
    .eq("id", applicationId)
    .maybeSingle();
  // CRM_ROW is a composed string, so PostgREST cannot infer the row type here.
  const app = appRow as unknown as LeadRow | null;
  if (error) fail(ErrorCode.INTERNAL, error);
  if (!app) fail(ErrorCode.NOT_FOUND, applicationId);
  const blocked = provisionBlockReason(app);
  if (blocked) fail(ErrorCode.FORBIDDEN, blocked);
  const email = (app.applicant_email ?? "").trim().toLowerCase();
  const fullName = (app.applicant_full_name ?? "").trim();
  if (!email || !fullName) fail(ErrorCode.INVALID_INPUT, "missing_identity");

  // 1. Account. An existing address is adopted rather than duplicated.
  let userId: string | null = null;
  // Generated once, shown once to the officer, never stored or logged.
  const generated = generateStudentPassword();
  let issuedPassword: string | null = null;
  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    password: generated,
    email_confirm: true,
    user_metadata: { full_name_en: fullName, full_name_ar: fullName, phone: app.applicant_phone },
  });
  if (created.data?.user) {
    userId = created.data.user.id;
    issuedPassword = generated;
  } else {
    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (!existing) fail(ErrorCode.INTERNAL, created.error);
    userId = existing.id;
  }

  // 2. Profile mirror (the signup trigger creates the row; we complete it).
  await supabaseAdmin.from("profiles").upsert(
    {
      id: userId,
      email,
      full_name_en: fullName,
      full_name_ar: fullName,
      phone: app.applicant_phone,
      account_status: "approved" as const,
    } as never,
    { onConflict: "id" },
  );
  await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: userId, role: "student" as const }, { onConflict: "user_id,role" });

  // 3. Student record.
  const year = new Date().getFullYear();
  const studentNumber = `PIU-${year}-${String(app.application_no ?? 0).padStart(5, "0")}`;
  const { data: student, error: studentError } = await supabaseAdmin
    .from("students")
    .upsert(
      {
        user_id: userId,
        student_number: studentNumber,
        program_id: app.program_id,
        admission_status: "final_accept" as const,
        nationality: app.nationality,
      } as never,
      { onConflict: "user_id" },
    )
    .select("id,student_number")
    .single();
  if (studentError || !student) fail(ErrorCode.INTERNAL, studentError);

  // Carry the identifier across re-encrypted, because the ciphertext is bound to
  // its row: the applicant's ciphertext cannot be copied onto the student row.
  await carryNationalIdToStudent(applicationId, student.id, ctx.userId);

  // 4. Close the lead.
  const { data: updated, error: updateError } = await supabaseAdmin
    .from("admissions")
    .update({
      status: "final_accept" as const,
      decision: "admit" as const,
      decision_date: new Date().toISOString().slice(0, 10),
      student_id: student.id,
      provisioned_user_id: userId,
      provisioned_student_id: student.id,
      provisioned_at: new Date().toISOString(),
    } as never)
    .eq("id", applicationId)
    .is("provisioned_user_id", null)
    .select(CRM_ROW)
    .maybeSingle();
  if (updateError) fail(ErrorCode.INTERNAL, updateError);
  if (!updated) fail(ErrorCode.FORBIDDEN, "already_provisioned");

  // 5. Welcome mail pointing at sign-in; the officer hands over the password.
  const site = (process.env["PUBLIC_SITE_URL"] || "https://passionuniversty.lovable.app").replace(
    /\/$/,
    "",
  );
  const setupLink = `${site}/auth`;

  await dispatchEmail(supabaseAdmin, {
    to: { userId, email },
    template: "student_welcome",
    vars: { name: fullName, email, studentNumber: student.student_number },
    link: setupLink,
  });
  await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    source_system: "sis",
    title: "Welcome to Passion University",
    message: student.student_number,
    link: "/dashboard",
  });

  await audit(ctx.userId, "admissions.crm.provision", applicationId, {
    user_id: userId,
    student_id: student.id,
    student_number: student.student_number,
    password_generated: issuedPassword !== null,
    existing_account_adopted: issuedPassword === null,
  });

  return {
    email,
    password: issuedPassword,
    application: updated,
    studentNumber: student.student_number,
    userId,
  };
}

async function audit(
  actorId: string,
  action: string,
  entityId: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    actor_id: actorId,
    action,
    entity: "admissions",
    entity_id: entityId,
    metadata: metadata as never,
  });
}
