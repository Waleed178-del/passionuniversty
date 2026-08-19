/**
 * End-to-end tests for the admissions workflow helpers against an in-memory
 * Supabase stand-in. They assert two things at once:
 *
 *  1. Null / malformed inputs are refused by the runtime validator before any
 *     database call happens, with structured `WorkflowInputError` codes.
 *  2. Every accepted path writes the expected audit trail (attempt → success,
 *     or attempt → denied with a reason).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorCode } from "@/lib/server-errors";
import { WorkflowInputError } from "@/lib/admissions-workflow.schemas";
import { auditActions, auditRows, fakeClient, type Rows } from "@/lib/testing/fake-supabase";

const STAFF_USER = "00000000-0000-4000-9000-000000000001";
const STUDENT_USER = "00000000-0000-4000-9000-000000000002";
const STUDENT_ID = "00000000-0000-4000-9000-000000000003";
const SLOT_ID = "00000000-0000-4000-9000-000000000004";
const ADMISSION_ID = "00000000-0000-4000-9000-000000000005";
const INTERVIEWER = "00000000-0000-4000-9000-000000000006";

let db: Rows;

vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return fakeClient(db);
  },
}));

vi.mock("@/lib/rate-limit.server", () => ({
  RATE_RULES: {
    slotBooking: {},
    interviewCancel: {},
    offerResponse: {},
    admissionDecision: {},
  },
  enforceRateLimit: vi.fn(async () => ({ allowed: true })),
}));

vi.mock("@/lib/email.server", () => ({
  notifyAndEmail: vi.fn(async () => ({ sent: false })),
}));

function seed() {
  db = {
    audit_log: [],
    notifications: [],
    interviews: [],
    user_roles: [
      { user_id: STAFF_USER, role: "registrar" },
      { user_id: STUDENT_USER, role: "student" },
    ],
    students: [
      {
        id: STUDENT_ID,
        user_id: STUDENT_USER,
        student_number: "S-1001",
        admission_status: "submitted",
        programs: { name_en: "Software Engineering", name_ar: "هندسة البرمجيات" },
      },
    ],
    admissions: [
      {
        id: ADMISSION_ID,
        student_id: STUDENT_ID,
        status: "submitted",
        decision: null,
        offer_response: null,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ],
    interview_slots: [
      {
        id: SLOT_ID,
        interviewer_id: INTERVIEWER,
        starts_at: "2030-01-01T09:00:00.000Z",
        ends_at: "2030-01-01T09:30:00.000Z",
        mode: "online",
        location_or_url: "https://meet.example/abc",
        is_available: true,
        booked_by_student_id: null,
      },
    ],
  };
}

/** Loads the workflow module fresh so mocks apply to its dynamic imports. */
async function workflow() {
  return import("@/lib/admissions-workflow.server");
}

const staffCtx = () => ({ supabase: fakeClient(db), userId: STAFF_USER });
const studentCtx = () => ({ supabase: fakeClient(db), userId: STUDENT_USER });

beforeEach(() => {
  seed();
});

describe("null and malformed inputs are refused before any write", () => {
  it("refuses a null slot id when booking", async () => {
    const { bookSlot } = await workflow();
    await expect(bookSlot(studentCtx(), null as any)).rejects.toBeInstanceOf(WorkflowInputError);
    expect(auditRows(db)).toHaveLength(0);
    expect(db.interviews).toHaveLength(0);
  });

  it("reports a structured code for the refused field", async () => {
    const { bookSlot } = await workflow();
    const error = await bookSlot(studentCtx(), null as any).catch((e) => e);
    expect(error.message).toBe(ErrorCode.INVALID_INPUT);
    expect(error.issues).toEqual([{ helper: "bookSlot", path: "", code: "required" }]);
  });

  it("refuses a non-uuid slot id", async () => {
    const { bookSlot } = await workflow();
    const error = await bookSlot(studentCtx(), "not-a-uuid").catch((e) => e);
    expect(error.issues[0].code).toBe("invalid_uuid");
  });

  it("refuses a null admission id on a decision and writes nothing", async () => {
    const { decide } = await workflow();
    const error = await decide(staffCtx(), {
      admissionId: null as any,
      decision: "admit",
    }).catch((e) => e);
    expect(error).toBeInstanceOf(WorkflowInputError);
    expect(error.issues[0]).toMatchObject({ helper: "decide", path: "admissionId" });
    expect(auditRows(db)).toHaveLength(0);
    expect(db.admissions[0].decision).toBeNull();
  });

  it("refuses a null decision value", async () => {
    const { decide } = await workflow();
    const error = await decide(staffCtx(), {
      admissionId: ADMISSION_ID,
      decision: null as any,
    }).catch((e) => e);
    expect(error.issues[0]).toMatchObject({ path: "decision" });
  });

  it("accepts null optional text and stores it as null", async () => {
    const { decide } = await workflow();
    await decide(staffCtx(), {
      admissionId: ADMISSION_ID,
      decision: "admit",
      reason: null,
      conditions: null,
    });
    expect(db.admissions[0].decision_reason).toBeNull();
    expect(db.admissions[0].conditions).toBeNull();
  });

  it("refuses a null offer response", async () => {
    const { respondToOffer } = await workflow();
    const error = await respondToOffer(studentCtx(), {
      admissionId: ADMISSION_ID,
      response: null as any,
    }).catch((e) => e);
    expect(error).toBeInstanceOf(WorkflowInputError);
    expect(auditRows(db)).toHaveLength(0);
  });

  it("refuses an empty slot batch", async () => {
    const { createSlots } = await workflow();
    const error = await createSlots(staffCtx(), { slots: [] }).catch((e) => e);
    expect(error).toBeInstanceOf(WorkflowInputError);
    expect(db.interview_slots).toHaveLength(1);
  });
});

describe("audit trail on accepted paths", () => {
  it("logs attempt then success when an applicant books a free slot", async () => {
    const { bookSlot } = await workflow();
    const { interview } = await bookSlot(studentCtx(), SLOT_ID);
    expect(interview.student_id).toBe(STUDENT_ID);
    expect(db.interview_slots[0].booked_by_student_id).toBe(STUDENT_ID);

    const actions = auditActions(db);
    expect(actions).toContain("interviews.book.attempt");
    expect(actions).toContain("interviews.book.success");
    const success = auditRows(db).find((r) => r.action === "interviews.book.success");
    expect(success.entity).toBe("admissions");
    expect(success.actor_id).toBe(STUDENT_USER);
    expect(success.metadata).toMatchObject({ slotId: SLOT_ID, studentId: STUDENT_ID });
  });

  it("logs a denial with a reason when the slot is already taken", async () => {
    const { bookSlot } = await workflow();
    db.interview_slots[0].booked_by_student_id = "someone-else";
    await expect(bookSlot(studentCtx(), SLOT_ID)).rejects.toThrow(ErrorCode.INVALID_INPUT);
    const denied = auditRows(db).find((r) => r.action === "interviews.book.denied");
    expect(denied.metadata).toMatchObject({ reason: "taken" });
  });

  it("logs a denial when a non-staff caller tries to decide", async () => {
    const { decide } = await workflow();
    await expect(
      decide(studentCtx(), { admissionId: ADMISSION_ID, decision: "admit" }),
    ).rejects.toThrow(ErrorCode.FORBIDDEN);
    const actions = auditActions(db);
    expect(actions).toEqual(["admissions.decide.attempt", "admissions.decide.denied"]);
    expect(auditRows(db)[1].metadata).toMatchObject({ reason: "not_staff" });
    expect(db.admissions[0].decision).toBeNull();
  });

  it("records a staff decision, the student status and the success entry", async () => {
    const { decide } = await workflow();
    const result = await decide(staffCtx(), {
      admissionId: ADMISSION_ID,
      decision: "conditional",
      conditions: "Provide transcripts",
    });
    expect(result).toEqual({ decision: "conditional", status: "conditional_accept" });
    expect(db.admissions[0].status).toBe("conditional_accept");
    expect(db.students[0].admission_status).toBe("conditional_accept");
    const success = auditRows(db).find((r) => r.action === "admissions.decide.success");
    expect(success.metadata).toMatchObject({
      decision: "conditional",
      status: "conditional_accept",
      studentId: STUDENT_ID,
    });
  });

  it("logs attempt then success when the applicant answers a conditional offer", async () => {
    const { decide, respondToOffer } = await workflow();
    await decide(staffCtx(), {
      admissionId: ADMISSION_ID,
      decision: "conditional",
      conditions: "Provide transcripts",
    });
    const result = await respondToOffer(studentCtx(), {
      admissionId: ADMISSION_ID,
      response: "accepted",
    });
    expect(result).toEqual({ response: "accepted" });
    expect(db.admissions[0].offer_response).toBe("accepted");
    const actions = auditActions(db);
    expect(actions).toContain("admissions.offer_response.attempt");
    expect(actions).toContain("admissions.offer_response.success");
  });

  it("logs a denial when there is no conditional offer to answer", async () => {
    const { respondToOffer } = await workflow();
    await expect(
      respondToOffer(studentCtx(), { admissionId: ADMISSION_ID, response: "accepted" }),
    ).rejects.toThrow(ErrorCode.INVALID_INPUT);
    const denied = auditRows(db).find((r) => r.action === "admissions.offer_response.denied");
    expect(denied.metadata).toMatchObject({ reason: "no_conditional_offer" });
  });

  it("logs a cancellation by the owning applicant and frees the slot", async () => {
    const { bookSlot, cancelInterview } = await workflow();
    const { interview } = await bookSlot(studentCtx(), SLOT_ID);
    await cancelInterview(studentCtx(), interview.id);
    expect(db.interview_slots[0].booked_by_student_id).toBeNull();
    expect(db.interview_slots[0].is_available).toBe(true);
    const success = auditRows(db).find((r) => r.action === "interviews.cancel.success");
    expect(success.metadata).toMatchObject({ slotId: SLOT_ID, byStaff: false });
  });
});
