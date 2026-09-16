/**
 * Admissions CRM server functions. Thin RPC wrappers — all logic and all
 * authorisation live in `admissions-crm.server.ts`.
 *
 * `submitPublicApplication` is deliberately unauthenticated (a prospect has no
 * account yet) and is therefore rate-limited by client address.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, fail } from "@/lib/server-errors";
import {
  ApplicationCreateSchema,
  ApplicationIdSchema,
  ListApplicationsSchema,
  SetReviewSchema,
  SetStatusSchema,
  UpdateApplicationSchema,
} from "@/lib/admissions-crm.schemas";

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input ?? {});
  if (!parsed.success) fail(ErrorCode.INVALID_INPUT, parsed.error.flatten());
  return parsed.data as z.infer<T>;
}

export const listAdmissionApplications = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => parse(ListApplicationsSchema, input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { listApplications } = await import("@/lib/admissions-crm.server");
    return listApplications(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data,
    );
  });

export const getAdmissionApplicationCounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { applicationCounts } = await import("@/lib/admissions-crm.server");
    return applicationCounts({
      supabase: context.supabase,
      userId: context.userId,
      correlationId: correlationIdOf(context),
    });
  });

export const createAdmissionApplication = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parse(ApplicationCreateSchema, input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { createApplication, isAdmissionsOfficer } = await import("@/lib/admissions-crm.server");
    const ctx = {
      supabase: context.supabase,
      userId: context.userId,
      correlationId: correlationIdOf(context),
    };
    if (!(await isAdmissionsOfficer(ctx))) fail(ErrorCode.FORBIDDEN, "not_admissions_officer");
    return createApplication(data, { source: "staff", createdBy: context.userId });
  });

export const updateAdmissionApplication = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parse(UpdateApplicationSchema, input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { updateApplication } = await import("@/lib/admissions-crm.server");
    return updateApplication(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data,
    );
  });

export const setAdmissionApplicationStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parse(SetStatusSchema, input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { setApplicationStatus } = await import("@/lib/admissions-crm.server");
    return setApplicationStatus(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data,
    );
  });

export const setAdmissionApplicationReview = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parse(SetReviewSchema, input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { setApplicationReview } = await import("@/lib/admissions-crm.server");
    return setApplicationReview(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data,
    );
  });

export const deleteAdmissionApplication = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parse(ApplicationIdSchema, input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { deleteApplication } = await import("@/lib/admissions-crm.server");
    return deleteApplication(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data.applicationId,
    );
  });

export const provisionAdmissionAccount = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parse(ApplicationIdSchema, input))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { provisionAccount } = await import("@/lib/admissions-crm.server");
    return provisionAccount(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data.applicationId,
    );
  });

/** Public intake: no account, no session. Throttled per client address. */
export const submitPublicApplication = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => parse(ApplicationCreateSchema, input))
  .handler(async ({ data }) => {
    const { enforceRateLimit, RATE_RULES } = await import("@/lib/rate-limit.server");
    const forwarded = getRequestHeader("x-forwarded-for") ?? "";
    const subject = (forwarded.split(",")[0] || "anonymous").trim().slice(0, 80);
    await enforceRateLimit(RATE_RULES.publicApply, `ip:${subject}`);

    // Identity: either identifier is accepted, but at least one is required.
    if (!data.applicantNationalId && !data.passportNo)
      fail(ErrorCode.INVALID_INPUT, "identity_required");
    // The three records are mandatory on the public path.
    if (!data.docIdentityPath || !data.docCertificatePath || !data.docPhotoPath)
      fail(ErrorCode.INVALID_INPUT, "documents_required");

    const { createApplication } = await import("@/lib/admissions-crm.server");
    const created = await createApplication(data, { source: "public", createdBy: null });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { dispatchEmail } = await import("@/lib/email.server");
    await dispatchEmail(supabaseAdmin, {
      to: { email: data.applicantEmail },
      template: "application_received",
      vars: {
        name: data.applicantFullName,
        applicationNo: String(created.application_no ?? ""),
      },
    });

    return { applicationNo: created.application_no, id: created.id };
  });

/**
 * Officer-only reveal of one applicant identifier. Every call is recorded in the
 * national-ID access log with the stated purpose and the request trace id.
 */
export const revealApplicantNationalIdFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    parse(ApplicationIdSchema.extend({ purpose: z.string().trim().min(3).max(120) }), input),
  )
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { revealApplicantNationalId } = await import("@/lib/admissions-crm.server");
    const { metric, METRICS } = await import("@/lib/log.server");
    metric(METRICS.nationalIdDecrypts);
    return revealApplicantNationalId(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data.applicationId,
      data.purpose,
    );
  });
