/**
 * Request-routing guard for the mobile REST facade.
 *
 * TanStack's SPA catch-all answers any unmatched path with the HTML shell and
 * HTTP 200. For `/api/mobile/*` that is a silent client hang: the app parses
 * JSON before reading the status. This registry lets the server entry decide,
 * for a path that fell through, whether the path is unknown (404) or the method
 * is unsupported (405) — and answer the standard JSON envelope either way.
 *
 * The registry lists path shapes only. Authorization and behaviour stay in the
 * route modules; nothing here is a second copy of a rule.
 */

export const MOBILE_API_PREFIX = "/api/mobile/";

type Entry = { pattern: RegExp; methods: string[] };

const ID = "[^/]+";

const ENTRIES: Entry[] = [
  { pattern: /^me$/, methods: ["GET"] },
  { pattern: /^dashboard$/, methods: ["GET"] },
  { pattern: /^timetable$/, methods: ["GET"] },
  { pattern: /^courses$/, methods: ["GET"] },
  { pattern: new RegExp(`^courses/${ID}$`), methods: ["GET"] },
  { pattern: new RegExp(`^courses/${ID}/materials$`), methods: ["GET"] },
  { pattern: new RegExp(`^courses/${ID}/materials/${ID}/download$`), methods: ["GET"] },
  { pattern: /^grades$/, methods: ["GET"] },
  { pattern: /^fees$/, methods: ["GET"] },
  { pattern: new RegExp(`^fees/invoices/${ID}$`), methods: ["GET"] },
  { pattern: /^notifications$/, methods: ["GET", "PATCH"] },
  { pattern: /^attendance$/, methods: ["GET"] },
  { pattern: /^id-card$/, methods: ["GET"] },
  { pattern: /^documents\/transcript$/, methods: ["POST"] },
  { pattern: new RegExp(`^documents/invoices/${ID}$`), methods: ["POST"] },
  { pattern: new RegExp(`^documents/receipts/${ID}$`), methods: ["POST"] },
  { pattern: /^requests$/, methods: ["GET", "POST"] },
  { pattern: /^support\/tickets$/, methods: ["GET", "POST"] },
  { pattern: new RegExp(`^support/tickets/${ID}$`), methods: ["GET", "POST"] },
  { pattern: /^profile-changes$/, methods: ["GET", "POST"] },
  { pattern: new RegExp(`^profile-changes/${ID}$`), methods: ["DELETE"] },
  { pattern: /^payments\/onsite$/, methods: ["POST"] },
  { pattern: /^payments\/providers$/, methods: ["GET"] },
  { pattern: /^payments\/checkout$/, methods: ["POST"] },
  { pattern: /^payments\/attempts$/, methods: ["GET"] },
  { pattern: new RegExp(`^payments/attempts/${ID}/refresh$`), methods: ["POST"] },
  { pattern: new RegExp(`^assignments/${ID}/submissions$`), methods: ["GET", "POST"] },
];

export function isMobileApiPath(pathname: string): boolean {
  return pathname.startsWith(MOBILE_API_PREFIX);
}

/** Strip the `/api/mobile/v1/` prefix and any trailing slash. */
function relativePath(pathname: string): string | null {
  const rest = pathname.slice(MOBILE_API_PREFIX.length);
  const slash = rest.indexOf("/");
  if (slash < 0) return null; // no version segment at all
  return rest.slice(slash + 1).replace(/\/+$/, "");
}

export type MobileRouteVerdict =
  | { kind: "known" }
  | { kind: "method_not_allowed"; allow: string[] }
  | { kind: "not_found" };

export function classifyMobileRequest(pathname: string, method: string): MobileRouteVerdict {
  const rel = relativePath(pathname);
  if (rel === null || rel === "") return { kind: "not_found" };
  const entry = ENTRIES.find((e) => e.pattern.test(rel));
  if (!entry) return { kind: "not_found" };
  const upper = method.toUpperCase();
  if (entry.methods.includes(upper)) return { kind: "known" };
  if (upper === "OPTIONS" || upper === "HEAD") return { kind: "known" };
  return { kind: "method_not_allowed", allow: entry.methods };
}

const MESSAGES = {
  not_found: { ar: "المسار غير موجود.", en: "Endpoint not found." },
  method_not_allowed: { ar: "طريقة الطلب غير مدعومة.", en: "Method not allowed." },
};

function localeOf(request: Request): "ar" | "en" {
  return (request.headers.get("accept-language") ?? "").toLowerCase().startsWith("en")
    ? "en"
    : "ar";
}

/**
 * Returns a JSON envelope when a mobile API request fell through to the SPA
 * shell (or produced any non-JSON body); otherwise returns null so the real
 * route response passes through untouched.
 */
export function guardMobileApiResponse(request: Request, response: Response): Response | null {
  const url = new URL(request.url);
  if (!isMobileApiPath(url.pathname)) return null;

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) return null;

  const verdict = classifyMobileRequest(url.pathname, request.method);
  const locale = localeOf(request);

  if (verdict.kind === "method_not_allowed") {
    return Response.json(
      {
        ok: false,
        error: { code: "method_not_allowed", message: MESSAGES.method_not_allowed[locale] },
      },
      { status: 405, headers: { allow: verdict.allow.join(", ") } },
    );
  }

  if (verdict.kind === "not_found") {
    return Response.json(
      { ok: false, error: { code: "not_found", message: MESSAGES.not_found[locale] } },
      { status: 404 },
    );
  }

  // Known route + supported method, but the body isn't JSON: the route never
  // ran (shell fallthrough) or crashed outside the envelope wrapper.
  return Response.json(
    { ok: false, error: { code: "internal_error", message: MESSAGES.not_found[locale] } },
    { status: 500 },
  );
}
