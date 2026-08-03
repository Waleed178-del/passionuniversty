import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";

const AuthAction = z.enum(["sign_in", "sign_up", "recovery", "magic_link", "mfa"]);

const AuthGuardInput = z.object({
  action: AuthAction,
  email: z.string().email().max(320).optional(),
});

function clientIp(): string {
  const request = getRequest();
  const headers = request?.headers;
  const raw =
    headers?.get("cf-connecting-ip") ??
    headers?.get("x-real-ip") ??
    headers?.get("x-forwarded-for")?.split(",")[0] ??
    "unknown";
  return raw.trim() || "unknown";
}

/**
 * Throttles unauthenticated auth attempts (sign-in, sign-up, password reset,
 * magic link, MFA challenge). Keyed on both the hashed email and the caller IP
 * so neither credential stuffing across accounts nor hammering one account
 * gets through. Public by design: it runs before a session exists.
 */
export const guardAuthAction = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = AuthGuardInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const { RATE_RULES, enforceRateLimit, hashSubject } = await import("@/lib/rate-limit.server");
    const rule = {
      sign_in: RATE_RULES.authSignIn,
      sign_up: RATE_RULES.authSignUp,
      recovery: RATE_RULES.authRecovery,
      magic_link: RATE_RULES.authMagicLink,
      mfa: RATE_RULES.authMfa,
    }[data.action];

    await enforceRateLimit(rule, `ip:${clientIp()}`, { metadata: { action: data.action } });
    if (data.email) {
      await enforceRateLimit(rule, `email:${await hashSubject(data.email)}`, {
        metadata: { action: data.action },
      });
    }
    return { ok: true };
  });

const UploadGuardInput = z.object({
  bucket: z.string().min(1).max(64),
  bytes: z
    .number()
    .int()
    .min(0)
    .max(1024 * 1024 * 1024),
});

/**
 * Single upload allowance check shared by every upload surface (avatars,
 * assignment submissions, knowledge-base documents, CMS media). Enforces both
 * a file-count budget and a total-bytes budget per user.
 */
export const guardUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = UploadGuardInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const { RATE_RULES, enforceRateLimit } = await import("@/lib/rate-limit.server");
    const subject = `user:${context.userId}`;
    await enforceRateLimit(RATE_RULES.upload, subject, {
      userId: context.userId,
      metadata: { bucket: data.bucket },
    });
    await enforceRateLimit(RATE_RULES.uploadBytes, subject, {
      weight: Math.max(1, data.bytes),
      userId: context.userId,
      metadata: { bucket: data.bucket },
    });
    return { ok: true };
  });
