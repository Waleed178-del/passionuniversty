# RAG API Contract — React app ⇄ Python service

Status: **frozen**. The React app in this repo is implemented against exactly this
contract (`src/services/ragApi.ts`). The Python service implements it. Changes
require updating both sides together.

- Base URL: injected into the React app via `VITE_RAG_API_URL` (e.g. `https://rag.example.com/api`).
- All paths below are relative to that base URL.
- All request and response bodies are JSON unless stated otherwise (upload is `multipart/form-data`).
- Timestamps: ISO 8601 UTC strings (e.g. `2026-08-03T12:04:11Z`).

## Authentication

Every request carries the caller's Lovable Cloud (Supabase) session JWT:

```
Authorization: Bearer <supabase_access_token>
```

The Python service MUST verify this JWT (Supabase project JWKS / JWT secret) and
derive the user identity from its `sub` claim. Do not trust any user id sent in a
request body. Unverified or expired tokens return `401` with the standard error
shape below.

Knowledge-base write endpoints are additionally restricted in the UI to users
with the `staff`, `super_admin`, or `teacher` role. The Python service SHOULD
enforce the same rule server-side (roles are readable from `public.user_roles`
for the authenticated user, or can be included as a custom JWT claim).

## Error shape (all non-2xx responses)

```json
{ "error": { "code": "document_not_found", "message": "Document not found" } }
```

- `code`: stable machine-readable snake_case string.
- `message`: short human-readable text; the React app renders it directly, so it
  must never contain stack traces, SQL, or provider internals.
- The client raises one `RagApiError { code, message, status }` for every failure,
  including network errors (`network_error`) and malformed streams
  (`stream_incomplete`, `stream_failed`).

## Endpoints

| Endpoint | Method | Purpose | Request | Response |
| --- | --- | --- | --- | --- |
| `/chat` | POST | Send a message, stream the reply | `{ conversation_id: string \| null, message: string, locale?: "ar" \| "en" }` | `text/event-stream` (see below) |
| `/conversations` | GET | List the caller's past conversations | — | `[{ id, title, updated_at }]` |
| `/conversations/{id}` | GET | Full message history | — | `[{ role, content, sources, created_at }]` |
| `/knowledge-base/documents` | GET | List ingested documents | — | `[{ id, filename, title, status, uploaded_at, tags, error }]` |
| `/knowledge-base/documents` | POST | Upload a document | `multipart/form-data`: `file` (required), `title` (optional), `tags` (optional, comma-separated) | `{ id, filename, title, status: "queued", uploaded_at, tags }` |
| `/knowledge-base/documents/{id}` | DELETE | Remove a document (and its vectors) | — | `{ id, deleted: true }` |
| `/knowledge-base/documents/{id}/status` | GET | Poll ingestion status | — | `{ id, status, error? }` |
| `/knowledge-base/documents/{id}/reindex` | POST | Re-run ingestion (optional) | — | `{ id, status: "queued" }` |

`status` is one of `queued` \| `processing` \| `indexed` \| `failed`. When
`failed`, `error` carries a short human-readable reason that the UI shows next to
the row.

Raw pasted text is sent through the same upload endpoint as a generated
`text/plain` file, so there is no separate `/text` endpoint.

`reindex` is optional: if the Python service does not implement it, return `404`
or `501` with the standard error shape and the UI surfaces the message.

## `/chat` SSE stream

Content type `text/event-stream`, no buffering (`Cache-Control: no-cache`,
`X-Accel-Buffering: no` behind nginx). Each event is a `data:` line holding JSON,
terminated by a blank line.

```
data: {"conversation_id": "conv_01H..."}

data: {"token": "Admission"}

data: {"token": " requires"}

data: {"done": true, "sources": [
  {"id": "chunk_1", "document_id": "doc_1", "filename": "regulations.pdf",
   "title": "Academic Regulations 2026", "snippet": "Students must register…", "score": 0.91}
]}

```

Rules:

- The **first** event SHOULD carry `conversation_id`, so the client can pin a new
  conversation to its URL before the reply finishes.
- Token events use `token` (`delta` is accepted as an alias).
- The stream MUST end with a single `{"done": true, "sources": [...]}` event.
  `sources` may be an empty array. If the client never sees `done`, it treats the
  reply as dropped and shows a **Regenerate** action.
- Mid-stream failures emit `data: {"error": {"code": "...", "message": "..."}}`
  and then close.
- Client aborts (user pressed Stop, navigated away) arrive as a closed request;
  the service should cancel work for that request.
- `sources` fields are all optional except that at least one of `filename` or
  `title` should be present for display.

## `conversation_id` vs `thread_id` — decision

**Decided: the wire field is `conversation_id`.**

Rationale: it matches the user-facing concept in this app (`/assistant/{id}` route
segment, "New conversation" action) and stays stable if the Python side swaps its
orchestration library. If the Python service uses LangGraph-style checkpointing,
it MUST map `conversation_id` onto its internal `thread_id`
(`config={"configurable": {"thread_id": conversation_id}}`) rather than renaming
the field. The ids are opaque strings to the React app — any format is fine as
long as they are stable, unguessable, and scoped to the owning user.

## CORS (required from the Python side)

Out of scope for the React app, but the Python service must allow this app's
origins, or every call fails in the browser before reaching any handler:

- `http://localhost:8080` (local dev)
- `https://id-preview--52f418b1-6eab-4300-af2f-22e87812493a.lovable.app` (preview)
- `https://passionuniversty.lovable.app` (published)
- any custom domain added later

Required CORS configuration:

- `Access-Control-Allow-Origin`: the specific origin (not `*`, because requests
  send an `Authorization` header)
- `Access-Control-Allow-Headers`: `Authorization, Content-Type, Accept`
- `Access-Control-Allow-Methods`: `GET, POST, DELETE, OPTIONS`
- preflight `OPTIONS` handled on every path above
- SSE responses must not be gzip-buffered by an intermediary proxy

## Limits and expectations

- Upload: max 20 MB per file (client-enforced; the service should reject larger).
- Accepted upload types: PDF, DOCX, DOC, TXT, MD, CSV, XLSX, PNG, JPEG.
- `/conversations` and `/knowledge-base/documents` return newest-first and may cap
  at 100 items; pagination can be added later as `?limit=&cursor=` without
  breaking the client.
- Ingestion is asynchronous: `POST` returns `queued` immediately and the client
  polls the list/status endpoints while anything is `queued` or `processing`.
