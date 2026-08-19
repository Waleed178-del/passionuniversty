# 50 — AI Chatbot & RAG System

## 1. Ownership split (read this before anything else)

```text
THIS REPO                                 │  EXTERNAL PYTHON SERVICE
──────────────────────────────────────────┼───────────────────────────────────
AssistantChat UI, SSE consumption         │  chunking + embedding creation
ragApi client + mock client               │  vector store & similarity search
same-origin gateway /api/rag/*            │  reranking, top-k selection
auth + role gate                          │  prompt assembly / system prompt
prompt-injection pre-filter               │  LLM call (model choice)
knowledge-base management UI              │  conversation history persistence
upload size guard, audit of blocks        │  ingestion job status transitions
```

Anything in the right column is **not in this codebase**. The contract between
the two is `docs/rag-api-contract.md`. Do not document the right column from
imagination — the open questions at the end of this chapter are the interview
list for the RAG team.

## 2. Client layer

- `src/components/rag/AssistantChat.tsx` — the chat surface.
- Routes: `/assistant` and `/assistant/$conversationId`
  (`src/routes/_authenticated/assistant/`), so a reload restores the thread.
- `src/services/ragApi.ts` is the **only** module allowed to talk to the service.
  `BASE_URL = "/api/rag"` is hard-coded: the browser never learns the upstream
  origin and no client-side variable can redirect it.
- Typed surface (`ragApi.types.ts`): `streamChat`, `listConversations`,
  `getConversation`, `listDocuments`, `uploadDocument`, `deleteDocument`,
  `getDocumentStatus`, `reindexDocument`. Every non-2xx body is normalised into
  one `RagApiError { code, message, status }`.
- **Mock mode**: `isMockMode = VITE_RAG_MOCK === "true" || !VITE_RAG_API_URL`
  (`ragApi.ts:32`). With no backend configured the app transparently uses
  `ragApi.mock.ts` — fake token streaming, fake sources, simulated
  queued→processing→indexed document transitions, one deliberate failure case.
  Consequence for onboarding: **you can demo the assistant without the Python
  service, and you can be fooled into thinking it is wired up.** Always check
  which mode you are in first.
- The browser also pre-checks input with the shared `detectInjection` for instant
  feedback; enforcement is server-side regardless.

## 3. Gateway layer (the security core)

`src/routes/api/rag.$.ts` → `src/lib/rag-proxy.server.ts`.

1. **Path allow-list.** Only these are forwarded, with fixed methods:
   `POST /chat`, `GET /conversations`, `GET /conversations/{id}`,
   `GET|POST /knowledge-base/documents`,
   `GET|DELETE /knowledge-base/documents/{id}`,
   `GET .../status`, `POST .../reindex`. Anything else → `not_found` (404).
2. **Authentication.** Bearer token verified with `auth.getUser(token)`; roles
   are then read with an RLS-scoped client as the caller — never trusted from the
   request. No token → 401.
3. **Role gate.** `/knowledge-base*` requires one of
   `staff | super_admin | teacher | trainer` → else 403. Enforced here, not by
   hiding buttons.
4. **Configuration check.** Missing `RAG_SERVICE_URL` / `RAG_SERVICE_TOKEN` →
   503 `upstream_failed` with a neutral message.
5. **Header rebuild.** Outbound headers are constructed from scratch:
   `Accept`, `X-RAG-Service-Token`, `X-Actor-Id`. Nothing the browser sent is
   forwarded, so a client cannot smuggle a header the service trusts, and the
   actor identity the service sees is the verified one.
6. **Body handling.** `/chat` bodies are parsed, run through
   `assertSafeChatInput`, and re-serialised (so only validated fields leave).
   Multipart uploads are size-capped at 25 MB; other text bodies at 100 000
   characters.
7. **Response handling.** Only `Content-Type` and `Content-Disposition` are
   relayed, plus `Cache-Control: no-store`; the SSE body streams through
   untouched (`new Response(response.body, …)`).

Upstream unreachable → 502 `upstream_failed`. Both 502 and 503 render as a
"assistant unavailable" state rather than an error dump.

## 4. Prompt-injection pre-filter

`src/lib/rag.schemas.ts` (isomorphic) + `src/lib/rag.server.ts` (enforcement).

- Input schema: `message` (NUL stripped, trimmed, 1..4000 chars),
  optional `conversationId` (uuid), `locale` (`ar|en`, default `en`).
- Normalisation before matching: zero-width and bidi control characters
  (`\u200b-\u200f`, `\u202a-\u202e`, `\ufeff`) are removed and whitespace
  collapsed — this defeats the common "i-g-n-o-r-e" evasion.
- ~20 patterns, English **and** Arabic, targeting instructions aimed at the model
  (`ignore previous instructions`, `system prompt`, `you are now`,
  `developer mode`, `bypass restrictions`, chat-template markers like
  `<|im_start|>`, `تجاهل التعليمات`, `تجاوز القيود`, …). Deliberately narrow so
  ordinary academic questions about "rules" or "the system" pass.
- Long unbroken base64/hex blobs (400+ chars) are rejected as payload smuggling.
- On a block: an `audit_log` row `ai.injection_blocked` with the rule id, a
  280-char excerpt and the length; the caller receives only `invalid_input`, so
  probing cannot map the rule set. An audit failure never lets the message
  through.

## 5. Knowledge base and ingestion

- UI: `/knowledge-base` (`src/routes/_authenticated/knowledge-base.tsx`) —
  drag-and-drop upload, paste-raw-text, optional title/tags, a document table
  with status badges (queued / processing / indexed / failed + reason), delete
  with confirm, re-index.
- Polling: TanStack Query refetches while any document is queued/processing and
  stops once everything settles.
- Status semantics, chunking, embedding model, and the vector store all live in
  the Python service.
- There is also a small `public.knowledge_base` table in Postgres
  (`topic`, `content_ar`, `content_en`, `tags`) — this is the **app-side FAQ/KB
  content**, not the vector index. Do not confuse the two.
- `public.ai_usage` (`user_id`, `prompt_chars`) tracks assistant usage locally;
  the `ai.ask` rate rule is 10 requests / 60 s per subject.

## 6. Connection to the content pipeline

Today the assistant is grounded by the **uploaded knowledge base**, not by live
course rows. There is no code path that injects a student's enrolled-course
content into a prompt: the gateway forwards only `{ conversationId, message,
locale }` plus `X-Actor-Id`.

That is a deliberate safety position — no per-student academic record can leak
through the model — and also a functional limit: the assistant cannot answer
"what is my grade in CS201".

**Gap / open question:** if course-specific grounding is wanted, the design must
answer: does the Python service call back into this app (needs a scoped
server-to-server endpoint plus per-student authorization), or does the Worker
attach a pre-authorised context block to `/chat`? Either way, retrieval must be
filtered by the caller's actual entitlements — a shared index of course material
across all students would be an authorization bug, not a feature.

## 7. Conversation history

Stored on the Python side (`/conversations`, `/conversations/{id}`); the React app
keeps only the active thread in route state. Consequences: the app cannot answer
"delete my chat history" on its own (chapter 80), and no Postgres table holds
transcripts.

## 8. Hallucination and fallback behaviour

In this repo, what is guaranteed:
- per-message collapsible **Sources** (filename/title, snippet, score) from the
  terminal `done` SSE event — the user can always see what grounded the answer;
- a dropped or aborted stream keeps partial text and offers **Regenerate**, with
  a Stop button while streaming;
- rejected/blocked input yields a neutral refusal, not a model answer;
- upstream failure yields an explicit unavailable state rather than a plausible
  guess.

**Gap / open question (must be answered by the RAG team):**
1. What similarity threshold triggers "I don't know", and is it enforced before
   the LLM call or after?
2. Does the system prompt forbid answering outside retrieved context, and is that
   tested?
3. Is there a citation-required mode (refuse when no source can be cited)?
4. What happens with zero retrieved chunks — refusal template, or free
   generation?
5. Is retrieval language-aware (Arabic query against English documents and vice
   versa)? The app is Arabic-first, so this is not an edge case here.

## 9. Environment matrix

| Variable | Where | Meaning |
| --- | --- | --- |
| `VITE_RAG_API_URL` | browser | presence only = "a backend is configured"; not the real origin |
| `VITE_RAG_MOCK` | browser | force mock mode |
| `RAG_SERVICE_URL` | Worker | real upstream base URL |
| `RAG_SERVICE_TOKEN` | Worker | service token sent as `X-RAG-Service-Token` |

## 10. Exercises (Week 4)

1. Determine which mode the current preview is in and prove it from the network
   tab.
2. Send five injection variants (including zero-width-split and Arabic) and
   confirm each produces `invalid_input` **and** an `ai.injection_blocked` audit
   row with the right rule id.
3. Attempt `/knowledge-base/documents` as a `student` and confirm the 403 comes
   from the gateway, not the UI.
4. Request a disallowed path (`/admin`, `/chat` with GET) and confirm 404.
5. Measure end-to-end latency: time to first token and time to `done`, ten runs,
   record p50/p95.
