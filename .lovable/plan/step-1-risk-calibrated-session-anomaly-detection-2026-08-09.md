Act as a Principal Security Engineer. We are hardening the Passion University Platform. The architecture relies on TanStack Start (React 19), Cloudflare Workers `workerd`), and Lovable Cloud (Supabase)[cite: 1]. 

You must adhere to the existing architectural rules:

- Do not alter the existing RLS doctrine or the `user_roles` structure[cite: 1].

- Do not introduce Node native modules `crypto`, `fs`); the runtime is a Cloudflare Worker[cite: 1].

- Server logic must remain split across `*.schemas.ts`, `*.server.ts`, and `*.functions.ts`[cite: 1].

- Do not log raw error text to the client; always throw a mapped `ErrorCode` from `src/lib/server-errors.ts`[cite: 1].

Execute the following four security upgrades sequentially. Do not proceed to the next step until the current one is fully implemented and passes type-checking `bunx tsc --noEmit`)[cite: 1].

### Step 1: Risk-Calibrated Session Anomaly Detection

Implement device/network binding with role-based logic and step-up authentication.

1. Create a `public.session_fingerprints` table (hashed token id, user id, hashed user-agent, IP prefix, status) with RLS enabled and service-role write isolation[cite: 1].

2. Create `src/lib/session-binding.server.ts` and `src/lib/session-binding.functions.ts`[cite: 1]. Implement a `requireBoundSession` middleware that composes on top of the existing `requireSupabaseAuth`[cite: 1].

3. Extract `cf-connecting-ip` and `user-agent`. Compare the current request against the stored fingerprint.

4. Apply the following role-based rules by checking `user_roles`[cite: 1]:

   - If role is `student`[cite: 1]: Tolerate IP drift. If `user-agent` drifts, throw `ErrorCode.UNAUTHORIZED`[cite: 1] and log `audit_log` event[cite: 1].

   - If role is administrative `super_admin`, `registrar`, `finance_staff`, `teacher`)[cite: 1]: IP drift is prohibited. If the IP changes, do NOT destroy the session. Instead, return `ErrorCode.FORBIDDEN` with a specific `requires_mfa` payload. 

5. Integrate with `src/lib/mfa.functions.ts`[cite: 1]: The UI must prompt the user for their TOTP code. Upon successful TOTP verification, update the `session_fingerprints` table with the new IP and restore access.

6. Apply `requireBoundSession` ONLY to destructive/financial RPCs (e.g., `fees.functions.ts`, `grading.functions.ts`)[cite: 1]. Standard read-only routes (e.g., `/learning`)[cite: 1] must retain the standard auth middleware.

### Step 2: RAG Pre-Flight Prompt Injection Filter

Harden the AI assistant pathways located in `src/services/ragApi.ts` and the associated server-side endpoints[cite: 1].

1. Implement a strict Zod schema in `src/lib/rag.schemas.ts` to sanitize the `message` input before it reaches the Lovable AI Gateway or the RAG service[cite: 1].

2. Add a pre-flight heuristic function that rejects common prompt injection vectors (e.g., "ignore all previous instructions", "system prompt", "bypass").

3. If an injection attempt is detected, throw `ErrorCode.INVALID_INPUT` and log the attempt to `audit_log` with the actor's ID[cite: 1].

### Step 3: Multi-Party Authorization (MPA) Core

Build the foundation for two-actor consensus on destructive actions.

1. Generate a Supabase migration script to create an `approval_requests` table with RLS enabled and a strict `assert_request_transition()` FSM model[cite: 1]. It must track `mutation_payload`, `initiator_id`, `approver_id`, and `status`.

2. Create `src/lib/mpa.functions.ts` and `src/lib/mpa.server.ts`[cite: 1]. 

3. Write a server function `requestHighPrivilegeAction` that inserts a pending action, and an `approveAction` function that strictly requires the `approver_id` to have the `super_admin` role[cite: 1] and be a different UUID than the `initiator_id`.

### Step 4: Strict Network Trust for RAG API

Upgrade the integration with the external Python RAG service[cite: 1].

1. The Python service currently relies solely on the Supabase JWT[cite: 1]. We must ensure requests only originate from our Cloudflare Worker, never from an extracted JWT run locally.

2. In the server-side RAG caller, inject a new custom header: `X-Platform-Service-Token`.

3. Populate this header using `process.env['RAG_SERVICE_TOKEN']`[cite: 1].

4. Update the technical documentation notes `rag-api-contract.md`[cite: 1]) to mandate that the Python service must validate both the Supabase JWT and this static infrastructure token.