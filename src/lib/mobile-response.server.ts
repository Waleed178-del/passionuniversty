/**
 * Response envelope + route wrapper for the mobile REST facade.
 *
 * The mobile client calls `res.json()` before it looks at the status code, so
 * every path here — success, refusal, crash — must answer JSON. An HTML error
 * page is a client-side hang, which is the failure this module exists to make
 * impossible.
 */
import { authenticateBearer, MobileAuthError, type MobileCtx } from "@/lib/mobile-auth.server";

export type MobileErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "invalid_input"
  | "rate_limited"
  | "credits_exhausted"
  | "upstream_failed"
  | "internal_error";

const STATUS: Record<MobileErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  invalid_input: 422,
  rate_limited: 429,
  credits_exhausted: 429,
  upstream_failed: 502,
  internal_error: 500,
};

/** Thrown by route bodies to select an envelope code explicitly. */
export class MobileError extends Error {
  code: MobileErrorCode;
  constructor(code: MobileErrorCode, message?: string) {
    super(message ?? code);
    this.name = "MobileError";
    this.code = code;
  }
}

export function ok<T>(data: T): Response {
  return Response.json({ ok: true, data }, { status: 200 });
}

export function fail(code: MobileErrorCode, message: string, ref?: string): Response {
  return Response.json(
    { ok: false, error: { code, message, ...(ref ? { ref } : {}) } },
    { status: STATUS[code] },
  );
}

/** Messages are shown verbatim by the app, so they follow `Accept-Language`. */
const MESSAGES: Record<MobileErrorCode, { ar: string; en: string }> = {
  unauthorized: { ar: "يلزم تسجيل الدخول.", en: "Sign-in required." },
  forbidden: { ar: "لا تملك صلاحية هذا الإجراء.", en: "You are not allowed to do this." },
  not_found: { ar: "العنصر غير موجود.", en: "Not found." },
  invalid_input: { ar: "البيانات المُرسلة غير صحيحة.", en: "The submitted data is not valid." },
  rate_limited: {
    ar: "محاولات كثيرة، أعد المحاولة لاحقًا.",
    en: "Too many attempts, try again later.",
  },
  credits_exhausted: { ar: "انتهت الحصة المتاحة.", en: "Quota exhausted." },
  upstream_failed: {
    ar: "خدمة خارجية غير متاحة حاليًا.",
    en: "An external service is unavailable.",
  },
  internal_error: { ar: "حدث خطأ غير متوقع.", en: "An unexpected error occurred." },
};

function messageFor(code: MobileErrorCode, locale: "ar" | "en"): string {
  return MESSAGES[code][locale];
}

/** Map anything thrown by a domain module onto one of the eight codes. */
function classify(err: unknown): MobileErrorCode {
  if (err instanceof MobileAuthError) return "unauthorized";
  if (err instanceof MobileError) return err.code;

  const raw = typeof err === "string" ? err : err instanceof Error ? err.message : "";
  const text = raw.toLowerCase();

  // Domain modules throw `ErrorCode` strings from `src/lib/deny.ts` / thrown
  // Errors whose message carries the reason. Match on those, never re-derive
  // the rule.
  if (/unauthor|not signed in|no session/.test(text)) return "unauthorized";
  if (/forbidden|denied|not allowed|permission|rls|row-level/.test(text)) return "forbidden";
  if (/not[_ ]found|no rows|missing/.test(text)) return "not_found";
  if (/invalid|validation|zod|required|must be/.test(text)) return "invalid_input";
  if (/rate[_ ]limit|too many/.test(text)) return "rate_limited";
  if (/credit|quota/.test(text)) return "credits_exhausted";
  if (/upstream|provider|gateway|timeout/.test(text)) return "upstream_failed";
  return "internal_error";
}

export type MobileHandlerArgs<P> = {
  ctx: MobileCtx;
  request: Request;
  params: P;
  /** Present when the client sent `Idempotency-Key`. */
  idempotencyKey: string | null;
};

/**
 * Wrap a mobile route body: authenticate, resolve locale and idempotency key,
 * and guarantee a JSON envelope on every outcome.
 */
export function withMobileRoute<P = Record<string, string>>(
  handler: (args: MobileHandlerArgs<P>) => Promise<unknown>,
) {
  return async ({
    request,
    params,
  }: {
    request: Request;
    params?: Record<string, string>;
  }): Promise<Response> => {
    const locale = (request.headers.get("accept-language") ?? "").toLowerCase().startsWith("en")
      ? "en"
      : "ar";
    try {
      const ctx = await authenticateBearer(request);
      const result = await handler({
        ctx,
        request,
        params: (params ?? {}) as P,
        idempotencyKey: request.headers.get("idempotency-key"),
      });
      if (result instanceof Response) return result;
      return ok(result ?? null);
    } catch (err) {
      const code = classify(err);
      if (code === "internal_error") {
        const ref = crypto.randomUUID();
        console.error(
          JSON.stringify({
            event: "mobile.route_error",
            ref,
            path: new URL(request.url).pathname,
            detail: err instanceof Error ? err.message : String(err),
          }),
        );
        return fail(code, `${messageFor(code, locale)} (ref: ${ref})`, ref);
      }
      return fail(code, messageFor(code, locale));
    }
  };
}

/** `{ items }` wrapper the mobile client expects for every list response. */
export function page<T>(items: T[], opts?: { page?: number; pageSize?: number; total?: number }) {
  return {
    items,
    page: opts?.page ?? 1,
    pageSize: opts?.pageSize ?? items.length,
    total: opts?.total ?? items.length,
  };
}

/** Parse a JSON body through a Zod-like schema; invalid input answers 422. */
export async function readJson<T>(
  request: Request,
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new MobileError("invalid_input", "body is not valid JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success || parsed.data === undefined) {
    throw new MobileError("invalid_input", "body failed validation");
  }
  return parsed.data;
}

/** Numeric search param with bounds. */
export function num(url: URL, key: string, fallback: number, min: number, max: number): number {
  const raw = Number(url.searchParams.get(key));
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(raw)));
}
