/**
 * Public contact-form intake. Thin wrapper — all logic runs inside the
 * handler: shared Zod validation, per-sender throttling, then storage in
 * `contact_messages` as the anonymous role so the RLS insert policy is the
 * real guard (no service-role write for untrusted form payloads).
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { contactSchema } from "@/schemas/contact";
import { ErrorCode, fail } from "@/lib/server-errors";
import { LOCALE_COOKIE } from "@/lib/locale.functions";

export const submitContactMessage = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = contactSchema.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data }) => {
    // Throttle per sender address before touching the database.
    const { enforceRateLimit, hashSubject, RATE_RULES } = await import("@/lib/rate-limit.server");
    await enforceRateLimit(RATE_RULES.contactSubmit, await hashSubject(data.email));

    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
    if (!url || !key) fail(ErrorCode.INTERNAL);

    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(url!, key!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key!.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
            headers.delete("Authorization");
          }
          headers.set("apikey", key!);
          return fetch(input, { ...init, headers });
        },
      },
    });

    const { error } = await client.from("contact_messages").insert({
      name: data.name,
      email: data.email,
      subject: data.subject,
      message: data.message,
      locale: getCookie(LOCALE_COOKIE) ?? "ar",
    });
    if (error) fail(ErrorCode.INTERNAL, error);
    return { ok: true as const };
  });
