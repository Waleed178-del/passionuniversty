/**
 * Bearer authentication for the mobile REST facade (`/api/mobile/v1/*`).
 *
 * These routes are called by the mobile app with a Supabase access token, so
 * they cannot use the server-function middleware. The client built here is
 * scoped to the caller's own JWT — exactly like `requireSupabaseAuth` — so
 * row-level rules stay the enforcement layer. The service-role key is never
 * used in a mobile route.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type MobileCtx = {
  userId: string;
  supabase: SupabaseClient<Database>;
  /** Resolved from `Accept-Language`; Arabic is the platform default. */
  locale: "ar" | "en";
};

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    // New-format Supabase API keys are opaque strings, not bearer JWTs.
    if (
      isNewSupabaseApiKey(supabaseKey) &&
      headers.get("Authorization") === `Bearer ${supabaseKey}`
    ) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

/** `ar` unless the caller explicitly prefers English. */
export function localeFromRequest(request: Request): "ar" | "en" {
  const raw = (request.headers.get("accept-language") ?? "").toLowerCase();
  const first = raw.split(",")[0]?.trim() ?? "";
  return first.startsWith("en") ? "en" : "ar";
}

export class MobileAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MobileAuthError";
  }
}

/**
 * Verify `Authorization: Bearer <jwt>` and return a user-scoped context.
 * Throws `MobileAuthError`, which the route wrapper maps to a JSON 401.
 */
export async function authenticateBearer(request: Request): Promise<MobileCtx> {
  const SUPABASE_URL = process.env["SUPABASE_URL"];
  const SUPABASE_PUBLISHABLE_KEY = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Missing Supabase server environment variables");
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new MobileAuthError("Missing bearer token");
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token || token.split(".").length !== 3) {
    throw new MobileAuthError("Invalid bearer token");
  }

  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY),
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getClaims(token);
  const sub = data?.claims?.sub;
  if (error || !sub) throw new MobileAuthError("Invalid bearer token");

  return { userId: sub, supabase, locale: localeFromRequest(request) };
}
