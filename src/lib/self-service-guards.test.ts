/**
 * Security regression tests for the three closed findings:
 *  - admissions_applicant_self_edit_status_window
 *  - interview_slots_booking_race_condition
 *  - students_update_own_pending_record_status_escalation
 */
import { describe, expect, it } from "vitest";
import {
  PROTECTED_ADMISSION_FIELDS,
  PROTECTED_SLOT_FIELDS,
  PROTECTED_STUDENT_FIELDS,
  offerResponseDecision,
  protectedFieldViolations,
  slotClaimDecision,
} from "@/lib/self-service-guards";

describe("admissions_applicant_self_edit_status_window", () => {
  const stored = {
    student_id: "s1",
    status: "submitted",
    decision: null,
    decision_date: null,
    decision_reason: null,
    conditions: null,
    offer_response: null,
    offer_responded_at: null,
    notes: "hello",
  };

  it("keeps the decision columns immutable for self-service edits", () => {
    for (const field of PROTECTED_ADMISSION_FIELDS) {
      expect(protectedFieldViolations(stored, { [field]: "tampered" }, PROTECTED_ADMISSION_FIELDS)).toEqual([
        field,
      ]);
    }
  });

  it("allows edits that only touch applicant-owned columns", () => {
    expect(
      protectedFieldViolations(stored, { notes: "updated" }, PROTECTED_ADMISSION_FIELDS),
    ).toEqual([]);
  });

  it("refuses an offer response before a conditional decision exists", () => {
    expect(offerResponseDecision(stored, "s1")).toEqual({
      ok: false,
      reason: "no_conditional_offer",
    });
  });

  it("refuses answering someone else's offer", () => {
    expect(offerResponseDecision({ ...stored, decision: "conditional" }, "other")).toEqual({
      ok: false,
      reason: "not_owner",
    });
  });

  it("allows exactly one response to a conditional offer", () => {
    const offered = { ...stored, decision: "conditional" };
    expect(offerResponseDecision(offered, "s1")).toEqual({ ok: true });
    expect(offerResponseDecision({ ...offered, offer_response: "accepted" }, "s1")).toEqual({
      ok: false,
      reason: "already_responded",
    });
  });
});

describe("interview_slots_booking_race_condition", () => {
  const free = { is_available: true, booked_by_student_id: null };

  it("lets an applicant claim a free slot", () => {
    expect(slotClaimDecision(free, "s1")).toEqual({ ok: true });
  });

  it("refuses a slot already claimed by anyone", () => {
    expect(slotClaimDecision({ ...free, booked_by_student_id: "s2" }, "s1")).toEqual({
      ok: false,
      reason: "taken",
    });
    expect(slotClaimDecision({ ...free, booked_by_student_id: "s1" }, "s1")).toEqual({
      ok: false,
      reason: "taken",
    });
  });

  it("refuses a withdrawn slot", () => {
    expect(slotClaimDecision({ is_available: false, booked_by_student_id: null }, "s1")).toEqual({
      ok: false,
      reason: "taken",
    });
  });

  it("refuses callers without an application and unknown slots", () => {
    expect(slotClaimDecision(free, null)).toEqual({ ok: false, reason: "no_application" });
    expect(slotClaimDecision(null, "s1")).toEqual({ ok: false, reason: "not_found" });
  });

  it("keeps scheduling metadata immutable while booking", () => {
    const stored = {
      interviewer_id: "i1",
      starts_at: "2026-09-01T10:00:00Z",
      ends_at: "2026-09-01T10:30:00Z",
      mode: "online",
      location_or_url: "https://meet/x",
    };
    const tampered = {
      interviewer_id: "i2",
      starts_at: "2026-09-02T10:00:00Z",
      mode: "in_person",
    };
    expect(protectedFieldViolations(stored, tampered, PROTECTED_SLOT_FIELDS).sort()).toEqual([
      "interviewer_id",
      "mode",
      "starts_at",
    ]);
  });
});

describe("students_update_own_pending_record_status_escalation", () => {
  const stored = {
    user_id: "u1",
    student_number: "PIU-1",
    admission_status: "submitted",
    national_id: "1234",
    national_id_normalized: "1234",
    phone: "+963900000000",
    enrolled_at: null,
    emergency_contact: "x",
  };

  it("locks identity, status and uniqueness columns", () => {
    for (const field of PROTECTED_STUDENT_FIELDS) {
      expect(protectedFieldViolations(stored, { [field]: "tampered" }, PROTECTED_STUDENT_FIELDS)).toEqual(
        [field],
      );
    }
  });

  it("does not block ordinary self-service columns", () => {
    expect(
      protectedFieldViolations(stored, { emergency_contact: "y" }, PROTECTED_STUDENT_FIELDS),
    ).toEqual([]);
  });

  it("treats a no-op write of a protected column as safe", () => {
    expect(
      protectedFieldViolations(stored, { admission_status: "submitted" }, PROTECTED_STUDENT_FIELDS),
    ).toEqual([]);
  });
});
