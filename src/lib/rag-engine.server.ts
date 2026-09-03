/**
 * In-project RAG engine.
 *
 * This replaces the former proxy to an external Python service: ingestion,
 * embedding, retrieval, answer streaming and conversation history all live
 * here, in the Worker, against Postgres + pgvector.
 *
 * Trust boundary rules kept from the proxy era:
 *  - only an explicit path allow-list is served;
 *  - the caller's Supabase token is verified and roles are read with RLS as the
 *    caller, never taken from the request;
 *  - `/knowledge-base*` requires a manager role, enforced here (not in the UI);
 *  - chat input passes the prompt-injection filter before any model call.
 */
import { assertSafeChatInput } from "@/lib/rag.server";
import { ErrorCode } from "@/lib/server-errors";
import { chunkText, isSupportedTextType, normalizeDocumentText } from "@/lib/rag-chunk";
import { RATE_RULES, enforceRateLimit } from "@/lib/rate-limit.server";
import type { RagDocument, RagSource } from "@/services/ragApi.types";
import { logError } from "@/lib/log.server";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_TEXT_CHARS = 400_000;
const RETRIEVED_CHUNKS = 6;
const MIN_SIMILARITY = 0.2;

/** Roles allowed to manage the knowledge base that grounds assistant answers. */
const KB_ROLES = new Set(["staff", "super_admin", "teacher", "trainer"]);

/**
 * Roles allowed to use the assistant at all. Any provisioned account (at
 * least one role) may chat; applicants without an assigned role are refused.
 * The UI hides the entry points, but this check is the enforcement.
 */
const ASSISTANT_ROLES = new Set([
  "student",
  "teacher",
  "staff",
  "trainer",
  "company",
  "super_admin",
  "registrar",
  "department_head",
  "dean",
  "student_affairs",
  "exam_board",
  "finance_staff",
  "admin",
]);

const ALLOWED: readonly { pattern: RegExp; methods: readonly string[] }[] = [
  { pattern: /^\/chat$/, methods: ["POST"] },
  { pattern: /^\/conversations$/, methods: ["GET"] },
  { pattern: /^\/conversations\/[^/]+$/, methods: ["GET"] },
  { pattern: /^\/knowledge-base\/documents$/, methods: ["GET", "POST"] },
  { pattern: /^\/knowledge-base\/documents\/[^/]+$/, methods: ["GET", "DELETE"] },
  { pattern: /^\/knowledge-base\/documents\/[^/]+\/status$/, methods: ["GET"] },
  { pattern: /^\/knowledge-base\/documents\/[^/]+\/reindex$/, methods: ["POST"] },
];

export function jsonError(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isAllowed(path: string, method: string): boolean {
  return ALLOWED.some((r) => r.pattern.test(path) && r.methods.includes(method));
}

/** Verifies the caller's Supabase access token; returns the user id and roles. */
async function authenticate(request: Request): Promise<{ userId: string; roles: string[] } | null> {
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

type DocumentRow = {
  id: string;
  title: string;
  filename: string;
  status: string;
  tags: string[] | null;
  error: string | null;
  created_at: string;
};

function toDocument(row: DocumentRow): RagDocument {
  return {
    id: row.id,
    filename: row.filename,
    title: row.title,
    status: row.status as RagDocument["status"],
    uploaded_at: row.created_at,
    tags: row.tags ?? [],
    error: row.error,
  };
}

/** Embeds a document's text and replaces its chunk rows. */
async function indexDocument(documentId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { embedTexts } = await import("@/lib/ai-gateway.server");

  const { data: doc } = await supabaseAdmin
    .from("kb_documents")
    .select("id, raw_text")
    .eq("id", documentId)
    .maybeSingle();
  if (!doc?.raw_text) {
    await supabaseAdmin
      .from("kb_documents")
      .update({ status: "failed", error: "no_extractable_text" })
      .eq("id", documentId);
    return;
  }

  await supabaseAdmin
    .from("kb_documents")
    .update({ status: "processing", error: null })
    .eq("id", documentId);

  try {
    const chunks = chunkText(doc.raw_text);
    if (chunks.length === 0) throw new Error("no_extractable_text");

    await supabaseAdmin.from("kb_chunks").delete().eq("document_id", documentId);

    // Batched so one oversized document cannot exceed a single gateway request.
    const BATCH = 32;
    for (let i = 0; i < chunks.length; i += BATCH) {
      const slice = chunks.slice(i, i + BATCH);
      const vectors = await embedTexts(slice);
      const rows = slice.map((content, j) => ({
        document_id: documentId,
        ordinal: i + j,
        content,
        char_count: content.length,
        embedding: `[${vectors[j].join(",")}]`,
      }));
      const { error } = await supabaseAdmin.from("kb_chunks").insert(rows as never);
      if (error) throw error;
    }

    await supabaseAdmin
      .from("kb_documents")
      .update({
        status: "indexed",
        error: null,
        chunk_count: chunks.length,
        char_count: doc.raw_text.length,
      })
      .eq("id", documentId);
  } catch (e) {
    logError({
      event: "rag.indexing_failed",
      detail: { documentId, error: e instanceof Error ? e.message : String(e) },
    });
    await supabaseAdmin
      .from("kb_documents")
      .update({
        status: "failed",
        error: e instanceof Error ? e.message.slice(0, 300) : "indexing_failed",
      })
      .eq("id", documentId);
  }
}

async function retrieve(question: string): Promise<{ sources: RagSource[]; context: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { embedOne } = await import("@/lib/ai-gateway.server");

  const vector = await embedOne(question);
  const { data, error } = await supabaseAdmin.rpc("kb_search", {
    _query: vector as unknown as never,
    _match_count: RETRIEVED_CHUNKS,
    _min_similarity: MIN_SIMILARITY,
  });
  if (error) {
    logError({ event: "rag.retrieval_failed", detail: error });
    throw new Error("retrieval_failed");
  }

  const rows = (data ?? []) as {
    chunk_id: string;
    document_id: string;
    content: string;
    title: string | null;
    filename: string | null;
    similarity: number;
  }[];

  const sources: RagSource[] = rows.map((r) => ({
    id: r.chunk_id,
    document_id: r.document_id,
    title: r.title ?? undefined,
    filename: r.filename ?? undefined,
    snippet: r.content.slice(0, 400),
    score: Math.round(r.similarity * 1000) / 1000,
  }));

  const context = rows
    .map((r, i) => `[${i + 1}] ${r.title ?? r.filename ?? "document"}\n${r.content}`)
    .join("\n\n---\n\n");

  return { sources, context };
}

function systemPrompt(locale: string, context: string): string {
  const language = locale === "ar" ? "Answer in Modern Standard Arabic." : "Answer in English.";
  if (!context) {
    return [
      "You are the Passion University assistant.",
      "No knowledge-base passages matched this question.",
      "Say clearly that you do not have information about it and suggest contacting the relevant office. Do not invent facts.",
      language,
    ].join("\n");
  }
  return [
    "You are the Passion University assistant.",
    "Answer ONLY from the numbered passages below. If they do not contain the answer, say you do not know.",
    "Never invent policies, dates, fees, or names. Cite passages as [1], [2] where useful.",
    language,
    "",
    "PASSAGES:",
    context,
  ].join("\n");
}

const sse = (payload: unknown) => `data: ${JSON.stringify(payload)}\n\n`;

async function handleChat(request: Request, userId: string): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(ErrorCode.INVALID_INPUT, "Malformed request body", 400);
  }

  // The browser sends snake_case; the schema is camelCase.
  const body = raw as Record<string, unknown>;
  const candidate = {
    message: body["message"],
    conversationId: body["conversationId"] ?? body["conversation_id"] ?? undefined,
    locale: body["locale"],
  };

  let safe: { message: string; conversationId?: string; locale: string };
  try {
    safe = (await assertSafeChatInput(candidate, userId)) as typeof safe;
  } catch {
    return jsonError(ErrorCode.INVALID_INPUT, "This message was rejected", 400);
  }

  try {
    await enforceRateLimit(RATE_RULES.aiAsk, userId, { userId });
    await enforceRateLimit(RATE_RULES.aiAskDaily, userId, { userId });
  } catch {
    return jsonError(ErrorCode.RATE_LIMITED, "Too many questions, please slow down", 429);
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Conversation ownership is verified server-side before anything is appended.
  let conversationId = safe.conversationId ?? null;
  if (conversationId) {
    const { data: conv } = await supabaseAdmin
      .from("ai_conversations")
      .select("id, user_id")
      .eq("id", conversationId)
      .maybeSingle();
    if (!conv || conv.user_id !== userId) {
      return jsonError(ErrorCode.NOT_FOUND, "Conversation not found", 404);
    }
  } else {
    const { data: created, error } = await supabaseAdmin
      .from("ai_conversations")
      .insert({
        user_id: userId,
        locale: safe.locale,
        title: safe.message.slice(0, 80),
      })
      .select("id")
      .single();
    if (error || !created) {
      logError({ event: "rag.conversation_insert_failed", detail: error });
      return jsonError(ErrorCode.INTERNAL, "Could not start a conversation", 500);
    }
    conversationId = created.id;
  }
  const convId: string = conversationId;

  await supabaseAdmin
    .from("ai_messages")
    .insert({ conversation_id: convId, role: "user", content: safe.message });

  const { data: history } = await supabaseAdmin
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", convId)
    .order("created_at", { ascending: false })
    .limit(9);

  const priorTurns = (history ?? [])
    .slice(1) // the message just inserted
    .reverse()
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  await supabaseAdmin.from("ai_usage").insert({
    user_id: userId,
    prompt_chars: safe.message.length,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: unknown) => controller.enqueue(encoder.encode(sse(payload)));
      let answer = "";
      let sources: RagSource[] = [];
      try {
        send({ conversation_id: convId });
        const retrieved = await retrieve(safe.message);
        sources = retrieved.sources;

        const { streamChatCompletion } = await import("@/lib/ai-gateway.server");
        for await (const token of streamChatCompletion([
          { role: "system", content: systemPrompt(safe.locale, retrieved.context) },
          ...priorTurns,
          { role: "user", content: safe.message },
        ])) {
          answer += token;
          send({ token });
        }

        if (answer.trim()) {
          await supabaseAdmin.from("ai_messages").insert({
            conversation_id: convId,
            role: "assistant",
            content: answer,
            sources: sources as never,
          });
          await supabaseAdmin
            .from("ai_conversations")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", convId);
        }

        send({ done: true, conversation_id: convId, sources });
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (e) {
        const code = e instanceof Error ? e.message : "upstream_failed";
        logError({
          event: "rag.chat_stream_failed",
          detail: e instanceof Error ? e.message : String(e),
        });
        send({
          error: {
            code: ["rate_limited", "credits_exhausted"].includes(code) ? code : "upstream_failed",
            message:
              code === "rate_limited"
                ? "The assistant is busy, please retry in a moment"
                : code === "credits_exhausted"
                  ? "The assistant is temporarily unavailable"
                  : "The assistant could not complete the answer",
          },
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    },
  });
}

async function handleUpload(request: Request, userId: string): Promise<Response> {
  const contentType = request.headers.get("Content-Type") ?? "";
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let title = "";
  let filename = "";
  let tags: string[] = [];
  let text = "";
  let byteSize: number | null = null;
  let sourceKind = "text";
  let docContentType: string | null = null;

  if (contentType.startsWith("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    const formTitle = form.get("title");
    const formTags = form.get("tags");
    const rawText = form.get("text");

    if (file instanceof File) {
      if (file.size > MAX_UPLOAD_BYTES) {
        return jsonError(ErrorCode.INVALID_INPUT, "The file is too large", 413);
      }
      if (!isSupportedTextType(file.type, file.name)) {
        return jsonError(
          ErrorCode.INVALID_INPUT,
          "Only plain-text formats (txt, md, csv, json, html) can be indexed",
          415,
        );
      }
      text = normalizeDocumentText(await file.text());
      filename = file.name;
      byteSize = file.size;
      sourceKind = "file";
      docContentType = file.type || null;
    } else if (typeof rawText === "string") {
      text = normalizeDocumentText(rawText);
    }
    if (typeof formTitle === "string") title = formTitle.trim();
    if (typeof formTags === "string") {
      tags = formTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 20);
    }
  } else {
    let body: { text?: unknown; title?: unknown; tags?: unknown };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonError(ErrorCode.INVALID_INPUT, "Malformed request body", 400);
    }
    if (typeof body.text === "string") text = normalizeDocumentText(body.text);
    if (typeof body.title === "string") title = body.title.trim();
    if (Array.isArray(body.tags)) {
      tags = body.tags.filter((t): t is string => typeof t === "string").slice(0, 20);
    }
  }

  if (!text) return jsonError(ErrorCode.INVALID_INPUT, "No text content was provided", 400);
  if (text.length > MAX_TEXT_CHARS) {
    return jsonError(ErrorCode.INVALID_INPUT, "The document is too long to index", 413);
  }

  const { data: doc, error } = await supabaseAdmin
    .from("kb_documents")
    .insert({
      title: title || filename || text.slice(0, 60),
      filename: filename || `${(title || "pasted-text").slice(0, 40)}.txt`,
      source_kind: sourceKind,
      content_type: docContentType,
      byte_size: byteSize ?? text.length,
      tags,
      status: "queued",
      raw_text: text,
      char_count: text.length,
      created_by: userId,
    })
    .select("id, title, filename, status, tags, error, created_at")
    .single();
  if (error || !doc) {
    logError({ event: "rag.document_insert_failed", detail: error });
    return jsonError(ErrorCode.INTERNAL, "Could not save the document", 500);
  }

  await indexDocument(doc.id);

  const { data: fresh } = await supabaseAdmin
    .from("kb_documents")
    .select("id, title, filename, status, tags, error, created_at")
    .eq("id", doc.id)
    .single();

  return json(toDocument((fresh ?? doc) as DocumentRow), 201);
}

export async function handleRagRequest(request: Request, splat: string): Promise<Response> {
  const path = `/${splat.replace(/^\/+/, "")}`.replace(/\/+$/, "") || "/";
  if (!isAllowed(path, request.method)) {
    return jsonError(ErrorCode.NOT_FOUND, "Unknown endpoint", 404);
  }

  const caller = await authenticate(request);
  if (!caller) return jsonError(ErrorCode.UNAUTHORIZED, "Sign in required", 401);
  const userId = caller.userId;

  // The assistant is for provisioned accounts only: a signed-in user with no
  // assigned role (e.g. an applicant mid-review) is refused server-side.
  if (!caller.roles.some((r) => ASSISTANT_ROLES.has(r))) {
    return jsonError(ErrorCode.FORBIDDEN, "Your account does not have assistant access", 403);
  }

  // Managing the documents that ground assistant answers is staff/instructor
  // only. Enforced here, server-side, not by hiding UI controls.
  if (path.startsWith("/knowledge-base") && !caller.roles.some((r) => KB_ROLES.has(r))) {
    return jsonError(ErrorCode.FORBIDDEN, "You do not have access to this resource", 403);
  }

  if (!process.env["LOVABLE_API_KEY"]) {
    return jsonError(ErrorCode.UPSTREAM_FAILED, "The assistant is not configured", 503);
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  try {
    if (path === "/chat") return await handleChat(request, userId);

    if (path === "/conversations") {
      const { data, error } = await supabaseAdmin
        .from("ai_conversations")
        .select("id, title, updated_at")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .limit(50);
      if (error) return jsonError(ErrorCode.INTERNAL, "Could not load conversations", 500);
      return json(data ?? []);
    }

    const convMatch = /^\/conversations\/([^/]+)$/.exec(path);
    if (convMatch) {
      const id = decodeURIComponent(convMatch[1]!);
      const { data: conv } = await supabaseAdmin
        .from("ai_conversations")
        .select("id, user_id")
        .eq("id", id)
        .maybeSingle();
      if (!conv || conv.user_id !== userId) {
        return jsonError(ErrorCode.NOT_FOUND, "Conversation not found", 404);
      }
      const { data } = await supabaseAdmin
        .from("ai_messages")
        .select("role, content, sources, created_at")
        .eq("conversation_id", id)
        .order("created_at", { ascending: true });
      return json(
        (data ?? []).map((m) => ({
          role: m.role,
          content: m.content,
          sources: (m.sources ?? []) as RagSource[],
          created_at: m.created_at,
        })),
      );
    }

    if (path === "/knowledge-base/documents") {
      if (request.method === "POST") return await handleUpload(request, userId);
      const { data, error } = await supabaseAdmin
        .from("kb_documents")
        .select("id, title, filename, status, tags, error, created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) return jsonError(ErrorCode.INTERNAL, "Could not load documents", 500);
      return json((data ?? []).map((d) => toDocument(d as DocumentRow)));
    }

    const statusMatch = /^\/knowledge-base\/documents\/([^/]+)\/status$/.exec(path);
    if (statusMatch) {
      const id = decodeURIComponent(statusMatch[1]!);
      const { data } = await supabaseAdmin
        .from("kb_documents")
        .select("id, status, error")
        .eq("id", id)
        .maybeSingle();
      if (!data) return jsonError(ErrorCode.NOT_FOUND, "Document not found", 404);
      return json(data);
    }

    const reindexMatch = /^\/knowledge-base\/documents\/([^/]+)\/reindex$/.exec(path);
    if (reindexMatch) {
      const id = decodeURIComponent(reindexMatch[1]!);
      const { data } = await supabaseAdmin
        .from("kb_documents")
        .select("id")
        .eq("id", id)
        .maybeSingle();
      if (!data) return jsonError(ErrorCode.NOT_FOUND, "Document not found", 404);
      await indexDocument(id);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }

    const docMatch = /^\/knowledge-base\/documents\/([^/]+)$/.exec(path);
    if (docMatch && request.method === "DELETE") {
      const id = decodeURIComponent(docMatch[1]!);
      const { error } = await supabaseAdmin.from("kb_documents").delete().eq("id", id);
      if (error) return jsonError(ErrorCode.INTERNAL, "Could not delete the document", 500);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }

    if (docMatch) {
      const id = decodeURIComponent(docMatch[1]!);
      const { data } = await supabaseAdmin
        .from("kb_documents")
        .select("id, title, filename, status, tags, error, created_at")
        .eq("id", id)
        .maybeSingle();
      if (!data) return jsonError(ErrorCode.NOT_FOUND, "Document not found", 404);
      return json(toDocument(data as DocumentRow));
    }

    return jsonError(ErrorCode.NOT_FOUND, "Unknown endpoint", 404);
  } catch (e) {
    logError({
      event: "rag.request_failed",
      route: path,
      detail: e instanceof Error ? (e.stack ?? e.message) : String(e),
    });
    return jsonError(ErrorCode.INTERNAL, "The assistant request failed", 500);
  }
}
