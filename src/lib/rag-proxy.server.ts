/**
 * Strict network trust boundary for the external RAG service.
 *
 * The browser never reaches the Python service. It talks only to this Worker,
 * which verifies the Supabase session, screens the prompt, and re-signs the
 * request with a service token the client never sees.
 */
import { assertSafeChatInput } from "@/lib/rag.server";
import { ErrorCode } from "@/lib/server-errors";

/** Paths the proxy is willing to forward, with their allowed methods. */
const ALLOWED: readonly { pattern: RegExp; methods: readonly string[] }[] = [
  { pattern: /^\/chat$/, methods: ["POST"] },
  { pattern: /^\/conversations$/, methods: ["GET"] },
  { pattern: /^\/conversations\/[^/]+$/, methods: ["GET"] },
  { pattern: /^\/knowledge-base\/documents$/, methods: ["GET", "POST"] },
  { pattern: /^\/knowledge-base\/documents\/[^/]+$/, methods: ["GET", "DELETE"] },
  { pattern: /^\/knowledge-base\/documents\/[^/]+\/status$/, methods: ["GET"] },
  { pattern: /^\/knowledge-base\/documents\/[^/]+\/reindex$/, methods: ["POST"] },
];

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function jsonError(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isAllowed(path: string, method: string): boolean {
  return ALLOWED.some((r) => r.pattern.test(path) && r.methods.includes(method));
}

/** Roles allowed to manage the knowledge base that grounds assistant answers. */
const KB_ROLES = new Set(["staff", "super_admin", "teacher", "trainer"]);

/** Verifies the caller's Supabase access token; returns the user id and roles. */
async function authenticate(
  request: Request,
): Promise<{ userId: string; roles: string[] } | null> {
  const header = request.headers.get("Authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
  if (!url || !key) return null;

  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;

  // Roles are read as the caller (RLS-scoped), never trusted from the request.
  const scoped = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        headers.set("Authorization", `Bearer ${token}`);
        return fetch(input, { ...init, headers });
      },
    },
  });
  const { data: roleRows } = await scoped
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id);

  return {
    userId: data.user.id,
    roles: (roleRows ?? []).map((r: { role: string }) => r.role),
  };
}


export async function proxyRagRequest(request: Request, splat: string): Promise<Response> {
  const path = `/${splat.replace(/^\/+/, "")}`.replace(/\/+$/, "") || "/";
  if (!isAllowed(path, request.method)) {
    return jsonError(ErrorCode.NOT_FOUND, "Unknown endpoint", 404);
  }

  const caller = await authenticate(request);
  if (!caller) return jsonError(ErrorCode.UNAUTHORIZED, "Sign in required", 401);
  const userId = caller.userId;

  // Managing the documents that ground assistant answers is staff/instructor
  // only. Enforced here, server-side, not by hiding UI controls.
  if (path.startsWith("/knowledge-base") && !caller.roles.some((r) => KB_ROLES.has(r))) {
    return jsonError(ErrorCode.FORBIDDEN, "You do not have access to this resource", 403);
  }

  const upstream = process.env["RAG_SERVICE_URL"]?.replace(/\/+$/, "");
  const serviceToken = process.env["RAG_SERVICE_TOKEN"];
  if (!upstream || !serviceToken) {
    return jsonError(ErrorCode.UPSTREAM_FAILED, "The assistant service is not configured", 503);
  }

  // Outbound headers are built from scratch: nothing the browser sent is
  // forwarded, so a client can never smuggle a header the service trusts.
  const headers = new Headers({
    Accept: request.headers.get("Accept") ?? "application/json",
    "X-RAG-Service-Token": serviceToken,
    "X-Actor-Id": userId,
  });


  let body: BodyInit | undefined;
  if (request.method !== "GET" && request.method !== "DELETE") {
    const contentType = request.headers.get("Content-Type") ?? "";

    if (path === "/chat") {
      let raw: unknown;
      try {
        raw = await request.json();
      } catch {
        return jsonError(ErrorCode.INVALID_INPUT, "Malformed request body", 400);
      }
      try {
        // Pre-flight injection filter: enforced here, not in the browser.
        const safe = await assertSafeChatInput(raw, userId);
        body = JSON.stringify(safe);
      } catch {
        return jsonError(ErrorCode.INVALID_INPUT, "This message was rejected", 400);
      }
      headers.set("Content-Type", "application/json");
    } else if (contentType.startsWith("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (file instanceof File && file.size > MAX_UPLOAD_BYTES) {
        return jsonError(ErrorCode.INVALID_INPUT, "The file is too large", 413);
      }
      body = form; // fetch re-generates the multipart boundary
    } else {
      const text = await request.text();
      if (text.length > 100_000) {
        return jsonError(ErrorCode.INVALID_INPUT, "Payload too large", 413);
      }
      body = text;
      if (contentType) headers.set("Content-Type", contentType);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${upstream}${path}${new URL(request.url).search}`, {
      method: request.method,
      headers,
      body,
    });
  } catch {
    return jsonError(ErrorCode.UPSTREAM_FAILED, "The assistant service is unreachable", 502);
  }

  // Only a safe subset of upstream response headers reaches the browser, and
  // the SSE body streams straight through.
  const out = new Headers({ "Cache-Control": "no-store" });
  for (const name of ["Content-Type", "Content-Disposition"]) {
    const value = response.headers.get(name);
    if (value) out.set(name, value);
  }

  return new Response(response.body, { status: response.status, headers: out });
}
