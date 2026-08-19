/**
 * Profile data-change workflow.
 *
 * Identity fields (legal names, email) are locked by the
 * `profiles_protect_identity_fields` trigger, so the only way they change for a
 * student is through this ledger. The decision itself is one database call:
 * `decide_profile_change` locks the request row, writes the profile, flips the
 * status, and appends the audit entry inside a single transaction — the
 * application never performs those as separate steps.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type {
  CreateChangeRequestValue,
  DecideChangeRequestValue,
  ListChangeRequestsValue,
} from "@/lib/profile-changes.schemas";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

const REVIEWER_ROLES = ["staff", "student_affairs", "super_admin"];

const ROW =
  "id,user_id,field,current_value,requested_value,reason,status,reviewed_by,review_note,decided_at,created_at";

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r) => r.role as string);
}

export async function isProfileReviewer(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return REVIEWER_ROLES.some((r) => roles.includes(r));
}

/** Creates a pending request, snapshotting the value it is replacing. */
export async function createRequest(ctx: Ctx, input: CreateChangeRequestValue) {
  const { data: profile, error: profileError } = await ctx.supabase
    .from("profiles")
    .select("full_name_ar,full_name_en,email,phone")
    .eq("id", ctx.userId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new Error("not_found");

  const current = profile[input.field] ?? null;
  if ((current ?? "") === input.requestedValue) throw new Error("no_change");

  const { data, error } = await ctx.supabase
    .from("data_change_requests")
    .insert({
      user_id: ctx.userId,
      field: input.field,
      current_value: current,
      requested_value: input.requestedValue,
      reason: input.reason || null,
    })
    .select(ROW)
    .single();

  // The partial unique index keeps one open request per field.
  if (error) {
    if (error.code === "23505" || error.message.includes("idx_dcr_one_pending")) {
      throw new Error("already_pending");
    }
    throw error;
  }
  return data;
}

/** Holder withdraws their own pending request; RLS enforces both conditions. */
export async function cancelRequest(ctx: Ctx, requestId: string) {
  const { data, error } = await ctx.supabase
    .from("data_change_requests")
    .update({ status: "cancelled" })
    .eq("id", requestId)
    .eq("user_id", ctx.userId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");
  return data;
}

export async function listRequests(ctx: Ctx, input: ListChangeRequestsValue) {
  if (input.scope === "review" && !(await isProfileReviewer(ctx))) throw new Error("forbidden");

  let query = ctx.supabase
    .from("data_change_requests")
    .select(ROW)
    .order("created_at", { ascending: false })
    .limit(200);

  if (input.scope === "mine") query = query.eq("user_id", ctx.userId);
  if (input.status !== "all") query = query.eq("status", input.status);

  const { data, error } = await query;
  if (error) throw error;

  const rows = data ?? [];
  if (input.scope === "mine" || rows.length === 0) return rows.map((r) => ({ ...r, holder: null }));

  // Reviewers need a name next to each request.
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: profiles } = await ctx.supabase
    .from("profiles")
    .select("id,full_name_ar,full_name_en,email")
    .in("id", ids);

  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  return rows.map((r) => ({ ...r, holder: byId.get(r.user_id) ?? null }));
}

/**
 * Approve or reject through the atomic database routine.
 *
 * The routine is service-role only (signed-in users cannot call it directly), so
 * the caller's reviewer role is verified here and the verified actor is passed
 * explicitly; the routine re-checks that actor's role before writing anything.
 */
export async function decideRequest(ctx: Ctx, input: DecideChangeRequestValue) {
  if (!(await isProfileReviewer(ctx))) throw new Error("forbidden");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("decide_profile_change", {
    _request_id: input.requestId,
    _approve: input.approve,
    _note: input.note || undefined,
    _actor: ctx.userId,
  });
  if (error) {
    if (error.message.includes("forbidden")) throw new Error("forbidden");
    if (error.message.includes("not_found")) throw new Error("not_found");
    if (error.message.includes("already_decided")) throw new Error("already_decided");
    throw error;
  }
  return data;
}
