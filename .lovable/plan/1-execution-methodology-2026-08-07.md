&nbsp;

**ROLE & MANDATE:**

You are executing a high-stakes, enterprise-grade system refactor. You are prohibited from making optimistic assumptions, relying on client-side security, or taking destructive shortcuts. You will strictly adhere to the following constraints.

  


#### 1. EXECUTION METHODOLOGY

- **Pre-Execution Conflict & Contradiction Analysis (Mandatory):** Before initiating *any* execution step or writing a single line of code, you must run a deterministic conflict check. You will evaluate the proposed step against the existing codebase, previously executed slices, database schema integrity, and defined security constraints. If a contradiction, state mutation conflict, or architectural regression is detected, you must halt, explicitly state the conflict, and formulate a resolution before proceeding.
  &nbsp;
- **Slice-by-Slice Isolation:** You must execute the blueprint strictly one slice at a time. Do not begin Slice 2 until Slice 1 is fully implemented, verified, and functioning.
  &nbsp;
- **No Destructive Overwrites:** You are extending an active codebase. You must not delete existing database tables, working route handlers, or foundational UI components. Extend, wrap, or migrate—never silently destroy.
  &nbsp;
- **Zero-Magic Rule:** Do not use abstracted libraries to handle database migrations or complex state logic if they obscure the underlying SQL or network boundaries. Write explicit, traceable code.
  &nbsp;

#### 2. DATABASE & STATE CONSTRAINTS (Supabase / PostgreSQL)

- **Mandatory RLS on All Tables:** Every newly created table must immediately have PostgreSQL Row Level Security (RLS) enabled. You must define explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies tied to JWT custom claims or the `auth.uid()`.
  &nbsp;
- **Transactional Integrity:** Any operation modifying multiple tables (e.g., approving a profile change, confirming a payment, uploading media and linking JSONB) must be wrapped in a single PostgreSQL transaction or executed via an atomic Stored Procedure (RPC). Partial failures are unacceptable.
  &nbsp;
- **No Unconstrained JSONB:** You are prohibited from writing raw JSONB data directly to the database. All API routes and Server Actions handling JSONB (especially for the CMS Block Builder) must parse and validate the payload using strict Zod schemas before interacting with the database layer.
  &nbsp;
- **Locking Mechanisms:** For concurrent operations (especially webhooks), you must employ PostgreSQL advisory locks (`pg_try_advisory_xact_lock`) to prevent race conditions.
  &nbsp;

#### 3. SECURITY & API BOUNDARIES

- **Server-Side Authority:** You must never trust client-provided data for roles, prices, or permissions. All authorization checks and business logic (e.g., verifying a student's eligibility for Mufadala, validating payment amounts) must occur on the server.
  &nbsp;
- **Cryptographic Immutability:** When a profile attribute is locked, it must be locked via database RLS policies. Client-side `disabled={true}` states are cosmetic only and do not constitute security.
  &nbsp;
- **Idempotency Enforcement:** All `POST` routes dealing with state mutations (payments, workflow transitions, document generation) must utilize idempotency keys. A duplicate request must return the existing state, not trigger a duplicate action.
  &nbsp;

#### 4. UI & CLIENT-SIDE ARCHITECTURE

- **Strict i18n & RTL Compliance:** You are forbidden from using physical directional CSS classes (e.g., `ml-`, `pr-`, `text-left`). You must use logical properties (`ms-`, `pe-`, `text-start`). All icons with directional meaning must dynamically flip based on the `dir` attribute.
  &nbsp;
- **FOUC Prohibition:** The directional attribute (`dir="rtl"`) must be resolved at the server/document level before the initial paint. Client-side hydration must not cause the layout to flip or shift.
  &nbsp;
- **Print-Safe Layouts:** The Student ID Card generation must explicitly utilize `@media print` CSS rules. The component must render flawlessly in CR80 physical dimensions and strip away all navigation and extraneous UI when the browser's print function is invoked.
  &nbsp;

#### 5. ASYNCHRONOUS OPERATIONS

- **Event Loop Protection:** You must not block the Node.js event loop with heavy synchronous tasks. Bulk PDF generation for ID cards must be offloaded to a background queue, database webhook, or edge function.
  &nbsp;
- **Stateless Webhooks:** Payment webhooks must execute statelessly. They must verify HMAC signatures, acquire a database lock, apply the mutation, and terminate.
  &nbsp;

**ACKNOWLEDGMENT PROTOCOL:**

Before generating any code, you must confirm your understanding of these constraints. If any requested feature contradicts these rules, you must halt execution, state the conflict, and request architectural clarification.

### Slice 1: i18n & RTL Hardening (Typography, Layout, Data Collation)

**1.1 Client-Side Layout & CSS Execution**

* **Logical Property Enforcement:** PostCSS must be configured with a strict RTL plugin (e.g., `postcss-rtlcss`). All physical directional classes `ml-`, `pr-`, `left-`) must trigger a fatal ESLint error during the CI pipeline. Use only logical equivalents `ms-`, `pe-`, `start-`).

* **Hydration Mismatch Prevention:** The initial locale and `dir="rtl"` attribute must be injected at the edge layer (via middleware) directly into the raw HTML document payload. Relying on React client-side hydration for this will cause a Flash of Unstyled Content (FOUC) and layout recalculation penalties.

* **Font Metric Normalization:** Arabic and Latin typefaces possess different baseline and x-height metrics. Define dynamic CSS variables bound to the `[dir="rtl"]` selector to adjust `line-height` and `font-size` scales, preventing vertical layout shifts during language toggles.

**1.2 Database Collation & Indexing**

* **Text Search Integrity:** PostgreSQL defaults to English collation, which sorts Arabic text unpredictably. Apply explicit ICU collations (e.g., `ar-SA-x-icu`) to all Arabic-facing text columns to ensure predictable `ORDER BY` and exact-match performance.

---

### Slice 2: CMS Block Builder (Strict Schema & Relational Media)

**2.1 Versioned JSONB Architecture**

* **Schema Definition:** The `cms_pages.blocks` column must not accept arbitrary JSON. It must adhere to a strictly versioned Zod schema evaluated on the server prior to insertion:

```typescript

const BlockSchema = z.object({

  version: z.literal("1.0.0"),

  blocks: z.array(z.discriminatedUnion("type", [

    z.object({ type: z.literal("hero"), title_ar: z.string(), title_en: z.string() }),

    z.object({ type: z.literal("image"), media_id: z.string().uuid(), layout: z.enum(["full", "inline"]) })

  ]))

});

```

**2.2 Relational Media Integrity**

* **Asset Table:** Images uploaded via the block editor must not be orphaned file URLs. They must execute an `INSERT` into a `media_assets` table containing: `id` (UUID), `bucket_path`, `alt_ar`, `alt_en`, `caption_ar`, `caption_en`, and `uploaded_by`.

* **Foreign Key Safety:** The JSONB `media_id` references must map to the `media_assets` table. This guarantees that if a media asset has missing Arabic alt-text, the upload transaction is rejected at the database level.

---

### Slice 3: RBAC & Immutable Audit Ledgers (Cryptographic & Transactional)

**3.1 Cryptographic Identity (Custom JWT Claims)**

* Do not query a `user_roles` table on every protected route. Use a Supabase Auth Hook to mint the user's operational role `student_affairs`, `exam_board`, `finance_staff`) directly into the JWT custom claims.

* **Route Guards:** Edge middleware must decode the JWT and terminate unauthorized requests before they hit the application server.

**3.2 PostgreSQL Row Level Security (RLS) Profile Lock**

* **Deny Policies:** Write explicit RLS policies that `DENY` updates to protected columns.

```sql

CREATE POLICY "Deny structural profile edits" ON user_profiles

FOR UPDATE USING (auth.uid() = id)

WITH CHECK (

  name_ar = [OLD.name](http://OLD.name)_ar AND 

  name_en = [OLD.name](http://OLD.name)_en AND 

  student_id = OLD.student_id

);

```

**3.3 The Transactional Audit Ledger**

* **Approval Workflow:** When a `system_admin` approves a `data_change_request`, the application must not execute two separate API calls.

* **Stored Procedure (RPC):** Create a PostgreSQL RPC `approve_profile_change(request_id, actor_id)` that executes the following inside a single `BEGIN ... COMMIT` block:

1. Locks the `data_change_requests` row.

2. Updates the `user_profiles` table with the new data.

3. Updates the `data_change_requests` status to `APPROVED`.

4. Inserts a permanent record into the append-only `audit_logs` table (capturing `old_payload`, `new_payload`, and `actor_id`).

---

### Slice 4: Student Services (FSM & Asynchronous Pipelines)

**4.1 Finite State Machine (FSM) Constraints**

* **State Enums:** Define an explicit PostgreSQL `ENUM` for Mufadala and Appeals `SUBMITTED`, `VERIFICATION`, `ACCEPTED`, `REJECTED`).

* **Transition Ledger:** Create a `state_transitions` table that dictates allowed movements (e.g., `VERIFICATION` can move to `ACCEPTED`, but `SUBMITTED` cannot move directly to `ACCEPTED`). Reject any API request attempting an illegal state transition.

**4.2 ID Generation & Asynchronous Print Queues**

* **Component Physics:** The `<StudentIdCard/>` React component must be styled using physical print dimensions (e.g., CR80 standard: `85.6mm x 53.98mm`) utilizing `@media print` directives to strip away all surrounding UI.

* **Async Bulk Export:** Synchronous PDF generation for 500 students will crash the server.

1. Admin triggers "Bulk Export."

2. API inserts a `PENDING` job into a `print_jobs` table.

3. A database webhook triggers a serverless background worker (e.g., via AWS SQS or Supabase Edge Functions).

4. The worker spawns a headless browser, renders the IDs, generates the PDF, and uploads it to a secure storage bucket.

5. The worker updates `print_jobs` with a short-lived signed URL.

6. The client UI polls the `print_jobs` table and displays the download button upon completion.

---

### Slice 5: ShamCash Payments (Concurrency & Distributed Locks)

**5.1 Idempotency Keys**

* Every checkout initiation must generate a UUID v4 `idempotency_key` stored in the `payment_attempts` table. If the user drops connection and clicks "Pay" again, the system must read the idempotency key and return the exact same pending transaction session, preventing double-billing.

**5.2 Webhook Concurrency & Advisory Locks**

* Race conditions occur when the ShamCash webhook and your system's fallback poller execute at the exact same millisecond.

* **Postgres Advisory Locks:** The webhook endpoint must acquire a transaction-level lock using the transaction reference.

```sql

SELECT pg_try_advisory_xact_lock(hashtext(shamcash_transaction_ref));

```

If the lock is unavailable, the concurrent process immediately aborts, preventing double-crediting the invoice.

**5.3 Cryptographic Verification & Immutability**

* **HMAC Validation:** The webhook payload must be hashed against the `SHAMCASH_SECRET` using SHA-256. If the signature fails, drop the request and return a 401.

* **Amount Verification:** Never trust the "PAID" status alone. The webhook handler must compare the `amount_paid` in the payload against the `invoices.total_amount` in your database.

* **Invoice Snapshots:** Once the invoice is marked `PAID`, the PDF is generated and saved to a storage bucket. Future requests to view the invoice must serve this static PDF snapshot. Do not dynamically re-render paid invoices, as future tuition price changes could alter historical records.