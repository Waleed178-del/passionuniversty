/**
 * Tests for the GDPR export and erasure workflow against the in-memory
 * Supabase stand-in: bundle scoping, duplicate-request protection, executor
 * gating, and the anonymisation steps of an approved erasure.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorCode } from "@/lib/server-errors";
import { ERASURE_KIND, anonymizedProfile, isPendingErasure } from "@/lib/gdpr";
import { auditActions, fakeClient, type Rows } from "@/lib/testing/fake-supabase";

const USER = "00000000-0000-4000-9000-000000000010";
const OTHER_USER = "00000000-0000-4000-9000-000000000011";
const STAFF_USER = "00000000-0000-4000-9000-000000000012";
const STUDENT_ID = "00000000-0000-4000-9000-000000000013";
const REGISTRAR = "00000000-0000-4000-9000-000000000014";

let db: Rows;
let exportOwnData: typeof import("@/lib/gdpr.server").exportOwnData;
let requestErasure: typeof import("@/lib/gdpr.server").requestErasure;
let executeErasure: typeof import("@/lib/gdpr.server").executeErasure;

vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return fakeClient(db);
  },
}));

vi.mock("@/lib/rate-limit.server", () => ({
  RATE_RULES: { gdprExport: {}, gdprErasure: {} },
  enforceRateLimit: vi.fn(async () => ({ remaining: 1 })),
}));

function ctx(userId: string) {
  return { supabase: fakeClient(db), userId, correlationId: "corr-test" };
}

function seedBase() {
  db["user_roles"] = [
    { user_id: USER, role: "student" },
    { user_id: OTHER_USER, role: "student" },
    { user_id: STAFF_USER, role: "staff" },
    { user_id: REGISTRAR, role: "registrar" },
  ];
  db["request_stage_definitions"] = [
    {
      id: "stage-1",
      request_type: "other",
      stage_key: "registrar_review",
      position: 1,
      label_ar: "مراجعة",
      label_en: "Review",
      approver_role: "registrar",
      requires_upload: false,
      sla_days: 5,
      is_terminal: false,
    },
  ];
  db["profiles"] = [
    { id: USER, email: "user@example.com", full_name_en: "Real Name", phone: "123" },
    { id: OTHER_USER, email: "other@example.com", full_name_en: "Other Name" },
  ];
  // National IDs are stored encrypted (Phase 1); no plaintext column exists.
  db["students"] = [
    {
      id: STUDENT_ID,
      user_id: USER,
      admission_status: "submitted",
      national_id_enc: null,
      national_id_hash: "hash-1",
      national_id_last4: "0001",
    },
  ];

}

beforeEach(async () => {
  db = {};
  seedBase();
  process.env["NATIONAL_ID_ENC_KEY"] = "test-enc-key-0123456789";
  process.env["NATIONAL_ID_HMAC_KEY"] = "test-hmac-key-0123456789";
  const { sealNationalId } = await import("@/lib/national-id.server");
  // Seal with the real helper so the export exercises a genuine decrypt.
  db["students"][0].national_id_enc = (await sealNationalId("01234560001", STUDENT_ID)).enc;
  ({ exportOwnData, requestErasure, executeErasure } = await import("@/lib/gdpr.server"));
});

describe("exportOwnData", () => {
  it("collects only the caller's rows across user- and student-scoped sections", async () => {
    db["enrollments"] = [
      { id: "e1", student_id: STUDENT_ID, course_id: "c1" },
      { id: "e2", student_id: "someone-else", course_id: "c1" },
    ];
    db["notifications"] = [
      { id: "n1", user_id: USER, title: "hi" },
      { id: "n2", user_id: OTHER_USER, title: "not yours" },
    ];

    const bundle = await exportOwnData(ctx(USER));

    expect(bundle.user_id).toBe(USER);
    expect(bundle.sections.profile).toHaveLength(1);
    expect(bundle.sections.profile[0].id).toBe(USER);
    expect(bundle.sections.student_record[0].id).toBe(STUDENT_ID);
    expect(bundle.sections.enrollments.map((r: any) => r.id)).toEqual(["e1"]);
    expect(bundle.sections.notifications.map((r: any) => r.id)).toEqual(["n1"]);
    expect(bundle.sections.invoices).toEqual([]);
    expect(auditActions(db)).toContain("gdpr.export");
  });

  it("gives the subject their own identifier without exposing key material", async () => {
    const bundle = await exportOwnData(ctx(USER));
    const record = bundle.sections.student_record[0];

    expect(record.national_id_enc).toBeUndefined();
    expect(record.national_id_hash).toBeUndefined();
    expect(record.national_id_keyver).toBeUndefined();
    expect("national_id" in record).toBe(true);
    // The self-read is accountable like every other reveal.
    expect(
      (db["national_id_access_log"] ?? []).some(
        (r: any) => r.actor_id === USER && r.purpose === "gdpr.export",
      ),
    ).toBe(true);
  });
});

describe("requestErasure", () => {
  it("files a workflow request carrying the erasure kind", async () => {
    const created = await requestErasure(ctx(USER), "please delete my account");

    expect(created?.id).toBeTruthy();
    const row = db["requests"].find((r) => r.id === created!.id);
    expect(row.type).toBe("other");
    expect(row.metadata.kind).toBe(ERASURE_KIND);
    expect(row.requester_id).toBe(USER);
    expect(auditActions(db)).toEqual(
      expect.arrayContaining(["request.create", "gdpr.erasure.requested"]),
    );
  });

  it("refuses a second erasure while one is still pending", async () => {
    await requestErasure(ctx(USER));
    await expect(requestErasure(ctx(USER))).rejects.toThrow(ErrorCode.INVALID_INPUT);
  });

  it("allows a new request after a previous one was rejected", async () => {
    await requestErasure(ctx(USER));
    db["requests"][0]!.status = "rejected";
    await expect(requestErasure(ctx(USER))).resolves.toBeTruthy();
  });
});

describe("executeErasure", () => {
  async function approvedErasure(): Promise<string> {
    const created = await requestErasure(ctx(USER));
    const row = db["requests"].find((r) => r.id === created!.id);
    row.status = "approved";
    return created!.id;
  }

  it("rejects callers without an executor role", async () => {
    const id = await approvedErasure();
    await expect(executeErasure(ctx(USER), id)).rejects.toThrow(ErrorCode.FORBIDDEN);
  });

  it("refuses requests that are not approved yet", async () => {
    const created = await requestErasure(ctx(USER));
    await expect(executeErasure(ctx(STAFF_USER), created!.id)).rejects.toThrow(
      ErrorCode.FORBIDDEN,
    );
  });

  it("refuses non-erasure requests", async () => {
    db["requests"] = [
      {
        id: "plain-1",
        requester_id: USER,
        status: "approved",
        metadata: { kind: "something_else" },
      },
    ];
    await expect(executeErasure(ctx(STAFF_USER), "plain-1")).rejects.toThrow(
      ErrorCode.INVALID_INPUT,
    );
  });

  it("anonymises identity, clears behavioural data and marks the request executed", async () => {
    db["national_id_registry"] = [
      { national_id_normalized: "nid1", owner_kind: "student", owner_id: STUDENT_ID },
    ];
    db["session_fingerprints"] = [{ id: "fp1", user_id: USER }];
    db["notifications"] = [{ id: "n1", user_id: USER, title: "old" }];
    db["ai_conversations"] = [{ id: "conv1", user_id: USER }];
    db["ai_messages"] = [{ id: "m1", conversation_id: "conv1", content: "hi" }];

    const id = await approvedErasure();
    const result = await executeErasure(ctx(STAFF_USER), id);

    expect(result.ok).toBe(true);
    const profile = db["profiles"].find((p) => p.id === USER);
    expect(profile.full_name_en).toBe(anonymizedProfile(USER).full_name_en);
    expect(profile.email).toBe(`erased-${USER}@erased.invalid`);
    expect(profile.phone).toBeNull();

    const student = db["students"].find((s) => s.id === STUDENT_ID);
    expect(student.national_id_enc).toBeNull();
    expect(student.national_id_hash).toBeNull();
    expect(student.national_id_last4).toBeNull();
    expect(result.refused).toEqual([]);
    expect(db["national_id_registry"]).toHaveLength(0);

    expect(db["session_fingerprints"]).toHaveLength(0);
    expect(db["ai_conversations"]).toHaveLength(0);
    expect(db["ai_messages"]).toHaveLength(0);

    const request = db["requests"].find((r) => r.id === id);
    expect(request.metadata.executed_at).toBeTruthy();
    expect(request.metadata.executed_by).toBe(STAFF_USER);
    expect(auditActions(db)).toContain("gdpr.erasure.executed");

    // The data subject is told, once, after their old notifications are gone.
    const notices = db["notifications"].filter((n) => n.user_id === USER);
    expect(notices).toHaveLength(1);
    expect(notices[0].title).toBe("Account erased");
  });

  it("retains the identifier under a legal retention window and records the refusal", async () => {
    // An enrolled student: the retention matrix outranks erasure for the ID.
    db["students"][0]!.admission_status = "final_accept";
    db["students"][0]!.updated_at = new Date().toISOString();
    db["enrollments"] = [{ id: "e1", student_id: STUDENT_ID, course_id: "c1" }];

    const id = await approvedErasure();
    const result = await executeErasure(ctx(STAFF_USER), id);

    expect(result.refused).toContain("student_national_id");
    const student = db["students"].find((s) => s.id === STUDENT_ID);
    // Untouched: the sealed identifier is still the value seeded before erasure.
    expect(typeof student.national_id_enc).toBe("string");
    expect(student.national_id_enc).toMatch(/^v\d+\./);

    const request = db["requests"].find((r) => r.id === id);
    expect(request.metadata.refused).toContain("student_national_id");
    // Behavioural data is still erased regardless of the identifier refusal.
    expect(db["session_fingerprints"] ?? []).toHaveLength(0);
  });

  it("cannot be executed twice", async () => {

    const id = await approvedErasure();
    await executeErasure(ctx(STAFF_USER), id);
    await expect(executeErasure(ctx(STAFF_USER), id)).rejects.toThrow(ErrorCode.INVALID_INPUT);
  });
});

describe("isPendingErasure", () => {
  it("tracks the erasure lifecycle", () => {
    const base = { id: "r", requester_id: USER, status: "open", metadata: { kind: ERASURE_KIND } };
    expect(isPendingErasure(base)).toBe(true);
    expect(isPendingErasure({ ...base, status: "rejected" })).toBe(false);
    expect(isPendingErasure({ ...base, metadata: { kind: ERASURE_KIND, executed_at: "x" } })).toBe(
      false,
    );
    expect(isPendingErasure({ ...base, metadata: {} })).toBe(false);
  });
});
