# React-Side Integration for the Python RAG Service

## Phase 1 — Assessment (done, from reading the repo)

- **Framework**: React 19 + TypeScript, Vite 8, TanStack Start v1 with TanStack Router (file routes in `src/routes`). No CRA/Next.
- **Styling**: Tailwind CSS v4 (`src/styles.css`) + shadcn/ui (Radix) components in `src/components/ui`. New UI reuses these — no second system.
- **Data fetching**: TanStack Query v5 everywhere; `sonner` for toasts. No axios. Backend logic goes through `createServerFn` today, but the Python service is external so calls go straight from the browser via `fetch`.
- **Env convention**: `VITE_*` for browser values (see `.env`). New variable: `VITE_RAG_API_URL`, plus `VITE_RAG_MOCK` for mock mode.
- **Auth**: Lovable Cloud (Supabase) session via `src/contexts/AuthContext.tsx`. Identity is a Supabase JWT — the client will attach `Authorization: Bearer <access_token>` from `supabase.auth.getSession()`.
- **Roles**: real role system exists — `user_roles` table + `hasAnyRole()` from AuthContext (`staff`, `super_admin`, `teacher`, …). No new permission system needed.
- **Locale/RTL**: i18next with Arabic default (RTL) and English toggle; `isRtl()` in `src/i18n/config.ts`. Both new screens use logical CSS properties (`ms-`/`me-`, `text-start`) and localized dates, and all strings go into `src/i18n/ar.json` / `en.json`.
- **Placement (your answers)**: new `/assistant` route for the Python-backed chat (existing `/ai` untouched); knowledge base at `/knowledge-base`, gated to `staff`, `super_admin`, `teacher`.
- **Assumptions flagged**: conversation history lives on the Python side (the contract has `/conversations` endpoints), so no new Supabase tables — the React app keeps only the active conversation in memory/route state. `conversation_id` is the contract term, with `thread_id` accepted as an alias (see contract).

## Phase 2 — Chat UI (`/assistant`, `/assistant/$conversationId`)

- Conversation list sidebar from `GET /conversations`, "New conversation" action, thread URL so reload restores that conversation via `GET /conversations/{id}`.
- Message list with auto-scroll, user/assistant turns, markdown rendering for assistant text (adds `react-markdown` + `remark-gfm`).
- Composer: textarea, Enter to send, disabled while streaming, "thinking…" indicator, autofocus after send/stream end/thread switch.
- Streaming: tokens appended as SSE events arrive; a dropped/aborted stream keeps partial text and shows a **Regenerate** button. Stop button while streaming.
- Per-message collapsible **Sources** section (filename/title + snippet + score) from the terminal `done` event.
- Empty / loading / error states, all RTL-aware and bilingual.

## Phase 3 — Knowledge base UI (`/knowledge-base`)

- Role gate via `hasAnyRole(["staff","super_admin","teacher"])`; non-permitted users get the existing access-denied pattern.
- Upload: drag-and-drop zone + file picker, multi-file, per-file progress (XHR upload for progress events), size/MIME reuse of `src/lib/storage.ts` limits.
- Paste-raw-text tab (title + body) posted as a generated text file.
- Optional metadata: title + tags.
- Document table: filename, title, tags, uploaded date (localized), status badge (queued / processing / indexed / failed) with failure reason.
- Polling: TanStack Query refetch interval while any document is queued/processing; stops when all settled.
- Delete with confirm; re-index action when the contract flag is present.
- Empty / loading / error states.

## Phase 4 — Communication layer

- **`src/services/ragApi.ts`** — the only module that touches the Python service. Reads `VITE_RAG_API_URL`, attaches the Supabase bearer token, typed function per endpoint (`streamChat`, `listConversations`, `getConversation`, `listDocuments`, `uploadDocument`, `deleteDocument`, `getDocumentStatus`, `reindexDocument`), and one `RagApiError { code, message, status }` the UI renders consistently. Chat streaming uses SSE (`fetch` + `ReadableStream` parsing so headers can carry auth), with `AbortController` support.
- **`src/services/ragApi.mock.ts`** — mock mode behind `VITE_RAG_MOCK=true`: fake token-by-token streaming with sources, in-memory conversation and document lists with simulated queued→processing→indexed transitions and one failure case. Selected inside `ragApi.ts` so components never know.
- **`docs/rag-api-contract.md`** — the frozen contract: the endpoint table, SSE event shapes (`{"token": "..."}` … `{"done": true, "sources": [...]}`), the single error shape `{ error: { code, message } }`, auth header expectation, the `conversation_id` vs `thread_id` decision and rationale, pagination/limits, and a CORS requirement note for this app's preview/published origins.
- **`.env.example`** with `VITE_RAG_API_URL` and `VITE_RAG_MOCK`; **README** note on switching from mock to the live service.
- Sidebar nav entries + i18n strings for both new routes; per-route `head()` metadata.

## Out of scope

No Python code, embeddings, chunking, vector store, prompt or model choices. No changes to the existing `/ai` assistant.
