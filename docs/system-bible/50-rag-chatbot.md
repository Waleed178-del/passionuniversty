# 50 — AI Chatbot & RAG System

## 1. Architecture (in-project, no external service)

```text
Browser (AssistantChat) ── /api/rag/* ──> Worker: rag-engine.server.ts
                                              │
        verify bearer + roles ────────────────┤
        injection pre-filter + rate limit ────┤
                                              ├─> Postgres kb_documents / kb_chunks (pgvector)
                                              ├─> Postgres ai_conversations / ai_messages
                                              └─> Lovable AI Gateway (embeddings + chat)
```

Everything runs inside this repo. There is no Python service and no proxy
allow-list — `/api/rag/$` owns authentication, validation, retrieval and the
model call directly.

## 2. Client layer

- `src/components/rag/AssistantChat.tsx` — the chat surface.
- Routes: `/assistant` and `/assistant/$conversationId`
  (`src/routes/_authenticated/assistant/`), so a reload restores the thread.
- `src/services/ragApi.ts` is the **only** module allowed to talk to the
  endpoint. `BASE_URL = "/api/rag"` is hard-coded; the browser never learns any
  model or gateway detail.
- Typed surface (`ragApi.types.ts`): `streamChat`, `listConversations`,
  `getConversation`, `listDocuments`, `uploadDocument`, `deleteDocument`,
  `getDocumentStatus`, `reindexDocument`. Every non-2xx body is normalised into
  one `RagApiError { code, message, status }`.
- There is **no mock mode anymore** — the engine is always live. The old
  `VITE_RAG_API_URL` / `VITE_RAG_MOCK` variables and `ragApi.mock.ts` were
  removed with the external service.

## 3. Engine layer (`src/lib/rag-engine.server.ts`)

`src/routes/api/rag.$.ts` forwards every request to `handleRagRequest`, which:

1. **Authenticates.** Bearer token verified with `auth.getUser(token)`; roles
   are read with an RLS-scoped client as the caller — never trusted from the
   request. No token → 401.
2. **Role gate.** `/knowledge-base*` requires one of
   `staff | super_admin | teacher | trainer` → else 403. Enforced here, not by
   hiding buttons.
3. **Validates.** `/chat` bodies pass Zod plus `assertSafeChatInput`
   (the injection pre-filter, §4). Multipart uploads are size-capped at 25 MB.
4. **Rate limits.** Chat runs through the `ai.ask` rule (10 / 60 s per user).
5. **Retrieves.** `embedOne` (Lovable AI Gateway,
   `openai/text-embedding-3-small`, 1536 dims) → `public.kb_search` RPC
   (service role only, cosine over `kb_chunks`, top-6, threshold 0.2).
6. **Generates.** `google/gemini-2.5-flash` over SSE. The system prompt answers
   **only** from the retrieved passages and says "I don't know" when retrieval
   is empty. The last 8 messages of the conversation are resent as history.
7. **Persists.** User and assistant turns land in `ai_messages`; `ai_usage`
   keeps the prompt character count. Citations (filename/title, snippet, score)
   travel in the terminal `done` SSE frame.

Errors map to typed codes: `unauthorized`, `forbidden`, `invalid_input`,
`rate_limited`, `credits_exhausted`, `upstream_failed`, `internal_error`.

## 4. Prompt-injection pre-filter

`src/lib/rag.schemas.ts` (isomorphic) + `src/lib/rag.server.ts` (enforcement).
Normalisation strips zero-width / bidi controls and collapses whitespace, then
~20 English and Arabic patterns target instructions aimed at the model
(`ignore previous instructions`, chat-template markers, `تجاهل التعليمات`, …).
Long base64/hex blobs are rejected as payload smuggling. A block writes an
`audit_log` row `ai.injection_blocked` (rule id + excerpt); the caller only
sees `invalid_input`, so probing cannot map the rule set. An audit failure
never lets the message through. The browser pre-checks with `detectInjection`
for instant feedback; enforcement is server-side regardless.

## 5. Knowledge base and ingestion

- UI: `/knowledge-base` (`src/routes/_authenticated/knowledge-base.tsx`) —
  drag-and-drop upload, paste-raw-text, optional title/tags, a document table
  with status badges (queued / processing / indexed / failed + reason), delete
  with confirm, re-index.
- Uploads accept plain-text formats only (txt, md, csv, json, html); binary
  files are refused with a clear message.
- Indexing is **inline in the request**: `rag-chunk.ts` normalises and chunks
  (≈1 800 chars with 200 overlap), the gateway embeds each chunk, chunks are
  replaced transactionally (`delete` + `insert`), and the document is marked
  `indexed` with its chunk count. Failures mark the document `failed` with the
  reason.
- `kb_chunks.embedding` is `extensions.vector(1536)` with an HNSW index; search
  goes through `private.match_kb_chunks` exposed as `public.kb_search`
  (jsonb-in, service-role execute only).
- `kb_chunks` and `ai_messages` have RLS enabled with **no policies on
  purpose**: they are reachable only with the service role from the engine.
- There is also a small `public.knowledge_base` table (`topic`, `content_ar`,
  `content_en`, `tags`) — app-side FAQ content, not the vector index. Do not
  confuse the two.

## 6. Grounding and the personal-data boundary

The assistant is grounded by the **uploaded knowledge base**, not by live
course rows. No code path injects a student's enrolled courses, grades or
finances into a prompt: the chat payload is only the message, a conversation id
and a locale. That is a deliberate safety position — no per-student academic
record can leak through the model — and also a functional limit: the assistant
cannot answer "what is my grade in CS201".

If course-specific grounding is ever wanted, retrieval must be filtered by the
caller's actual entitlements — a shared index across all students would be an
authorization bug, not a feature.

## 7. Conversation history

Stored in Postgres (`ai_conversations` / `ai_messages`), owned per user, RLS
scoped to the owner (`user_id = auth.uid()`), so GDPR deletion is a plain row
delete. The list shows the 50 most recent threads; thread reads 404 for
non-owners.

## 8. Hallucination and fallback behaviour

Guaranteed in this repo:

- per-message collapsible **Sources** (filename/title, snippet, score) from the
  terminal `done` event — the user can always see what grounded the answer;
- the system prompt restricts answers to retrieved passages and demands an "I
  don't know" when retrieval returns nothing (threshold 0.2);
- a dropped or aborted stream keeps partial text and offers **Regenerate**,
  with a Stop button while streaming;
- rejected/blocked input yields a neutral refusal, not a model answer;
- gateway failures surface as `upstream_failed` / `credits_exhausted` rather
  than a plausible guess.

Open refinements: the similarity threshold is fixed at 0.2 (no per-locale
tuning yet), and retrieval is embedding-only — Arabic↔English cross-language
matching depends on the multilingual embedding model.

## 9. Environment

| Variable | Where | Meaning |
| --- | --- | --- |
| `LOVABLE_API_KEY` | Worker | Lovable AI Gateway key; embeddings + chat calls |

No browser-side assistant variables exist. Rate rule `ai.ask`: 10 messages /
60 s per user.

## 10. Exercises (Week 4)

1. Upload a fees-policy text document, confirm chunks + embeddings appear in
   `kb_chunks`, and ask a question whose answer only exists in that document;
   verify the answer cites it.
2. Send five injection variants (including zero-width-split and Arabic) and
   confirm each produces `invalid_input` **and** an `ai.injection_blocked`
   audit row with the right rule id.
3. Attempt `/knowledge-base/documents` as a `student` and confirm the 403 comes
   from the engine, not the UI.
4. Confirm conversation isolation: read another user's conversation id and
   expect 404.
5. Measure end-to-end latency: time to first token and time to `done`, ten
   runs, record p50/p95.
