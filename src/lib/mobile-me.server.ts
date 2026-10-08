/**
 * `/me` payload. Kept out of the route file so it can be unit-tested with a
 * fake client, and so the route stays a three-line wrapper.
 */
import type { MobileCtx } from "@/lib/mobile-auth.server";

export type MobileMe = {
  id: string;
  email: string;
  fullName?: string;
  phone?: string;
  nationalIdOnFile?: boolean;
  accountStatus: string;
  roles: string[];
};

type Ctx = Pick<MobileCtx, "userId" | "locale"> & { supabase: any };

export async function buildMe(ctx: Ctx): Promise<MobileMe> {
  const [{ data: profile }, { data: roleRows }, { data: student }] = await Promise.all([
    ctx.supabase
      .from("profiles")
      .select("id,email,full_name_ar,full_name_en,phone,account_status")
      .eq("id", ctx.userId)
      .maybeSingle(),
    ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId),
    ctx.supabase
      .from("students")
      .select("national_id_last4")
      .eq("user_id", ctx.userId)
      .maybeSingle(),
  ]);

  const roles = (roleRows ?? []).map((r: { role: string }) => r.role);
  const fullName =
    (ctx.locale === "en" ? profile?.full_name_en : profile?.full_name_ar) ??
    profile?.full_name_en ??
    profile?.full_name_ar ??
    undefined;

  return {
    id: ctx.userId,
    email: profile?.email ?? "",
    ...(fullName ? { fullName } : {}),
    ...(profile?.phone ? { phone: profile.phone } : {}),
    nationalIdOnFile: Boolean(student?.national_id_last4),
    // A profile row is created by trigger on sign-up; treat a missing row as
    // pending rather than inventing an approved account.
    accountStatus: profile?.account_status ?? "pending",
    roles,
  };
}
