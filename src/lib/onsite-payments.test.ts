import { describe, expect, it } from "vitest";
import {
  confirmOnsitePayment,
  declareOnsitePayment,
  listPendingOnsitePayments,
  rejectOnsitePayment,
  withdrawOnsitePayment,
  type OnsiteDeps,
} from "./onsite-payments.server";
import { fakeClient, type Rows } from "@/lib/testing/fake-supabase";

const STUDENT = "user-student";
const OTHER = "user-other";
const FINANCE = "user-finance";

type Row = Record<string, unknown>;

function seedRows(extra?: Record<string, Row[]>): Rows {
  return {
    user_roles: [{ user_id: FINANCE, role: "finance_staff", revoked_at: null }],
    students: [
      {
        id: "s-1",
        user_id: STUDENT,
        student_number: "PIU-0001",
        faculty_id: null,
        national_id: null,
      },
      {
        id: "s-2",
        user_id: OTHER,
        student_number: "PIU-0002",
        faculty_id: null,
        national_id: null,
      },
    ],
    invoices: [
      {
        id: "inv-1",
        student_id: "s-1",
        invoice_number: "INV-0001",
        status: "issued",
        currency: "SYP",
        total_amount: 1000,
        paid_amount: 200,
      },
      {
        id: "inv-draft",
        student_id: "s-1",
        status: "draft",
        currency: "SYP",
        total_amount: 500,
        paid_amount: 0,
      },
      {
        id: "inv-paid",
        student_id: "s-1",
        status: "paid",
        currency: "SYP",
        total_amount: 500,
        paid_amount: 500,
      },
    ],
    ...extra,
  };
}

function seedCtx(uid: string, extra?: Record<string, Row[]>) {
  const rows = seedRows(extra);
  return { ctx: { supabase: fakeClient(rows), userId: uid }, rows };
}

function spies() {
  const calls = { audit: [] as any[], notify: [] as any[], rateLimit: [] as any[] };
  const deps: OnsiteDeps = {
    audit: async (action, entityId, metadata) => {
      calls.audit.push({ action, entityId, metadata });
    },
    notify: async (userId, title, message, link) => {
      calls.notify.push({ userId, title, message, link });
    },
    rateLimit: async (subject) => {
      calls.rateLimit.push(subject);
    },
  };
  return { deps, calls };
}

describe("on-site payment declarations", () => {
  it("student declares a pending claim on their own issued invoice", async () => {
    const { ctx, rows } = seedCtx(STUDENT);
    const { deps, calls } = spies();
    const result = await declareOnsitePayment(
      ctx,
      { invoiceId: "inv-1", amount: 300, method: "cash", reference: null },
      deps,
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(typeof result.paymentId).not.toBe("number");
    expect(calls.rateLimit).toEqual([STUDENT]);
    expect(calls.audit).toHaveLength(1);
    expect(calls.audit[0]).toMatchObject({
      action: "payment_records.declare_on_site",
      metadata: { amount: 300, method: "cash" },
    });
    expect(rows["payment_records"]?.[0]).toMatchObject({
      invoice_id: "inv-1",
      student_id: "s-1",
      amount: 300,
      currency: "SYP",
      payment_method: "cash",
      status: "pending",
    });
  });

  it("refuses to declare on another student's invoice without leaking existence", async () => {
    const { ctx } = seedCtx(OTHER);
    const { deps } = spies();
    const result = await declareOnsitePayment(
      ctx,
      { invoiceId: "inv-1", amount: 100, method: "cash" },
      deps,
    );
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });

  it("refuses draft and fully-paid invoices", async () => {
    const { ctx } = seedCtx(STUDENT);
    const { deps } = spies();
    await expect(
      declareOnsitePayment(ctx, { invoiceId: "inv-draft", amount: 100, method: "cash" }, deps),
    ).resolves.toEqual({ ok: false, reason: "invoice_not_payable" });
    await expect(
      declareOnsitePayment(ctx, { invoiceId: "inv-paid", amount: 100, method: "cash" }, deps),
    ).resolves.toEqual({ ok: false, reason: "nothing_due" });
  });

  it("refuses amounts above the current outstanding", async () => {
    const { ctx } = seedCtx(STUDENT);
    const { deps } = spies();
    const result = await declareOnsitePayment(
      ctx,
      { invoiceId: "inv-1", amount: 900, method: "cash" }, // outstanding is 800
      deps,
    );
    expect(result).toEqual({ ok: false, reason: "exceeds_outstanding", outstanding: 800 });
  });

  it("refuses a second pending claim on the same invoice (fast path)", async () => {
    const { ctx } = seedCtx(STUDENT, {
      payment_records: [
        {
          id: "pay-1",
          invoice_id: "inv-1",
          student_id: "s-1",
          amount: 100,
          currency: "SYP",
          payment_method: "cash",
          status: "pending",
        },
      ],
    });
    const { deps } = spies();
    const result = await declareOnsitePayment(
      ctx,
      { invoiceId: "inv-1", amount: 100, method: "bank_transfer" },
      deps,
    );
    expect(result).toEqual({ ok: false, reason: "claim_already_pending" });
  });

  it("maps a lost unique-index race to claim_already_pending", async () => {
    const { ctx } = seedCtx(STUDENT);
    const realFrom = ctx.supabase.from.bind(ctx.supabase);
    ctx.supabase.from = (table: string) => {
      if (table !== "payment_records") return realFrom(table);
      return {
        select: (...args: any[]) => realFrom(table).select(...(args as [any])),
        insert: () => ({
          select: () => ({
            single: async () => ({ data: null, error: { code: "23505", message: "duplicate" } }),
          }),
        }),
      };
    };
    const { deps } = spies();
    const result = await declareOnsitePayment(
      ctx,
      { invoiceId: "inv-1", amount: 100, method: "cash" },
      deps,
    );
    expect(result).toEqual({ ok: false, reason: "claim_already_pending" });
  });

  it("refuses users with no student row", async () => {
    const { ctx } = seedCtx("user-nobody");
    const { deps } = spies();
    const result = await declareOnsitePayment(
      ctx,
      { invoiceId: "inv-1", amount: 100, method: "cash" },
      deps,
    );
    expect(result).toEqual({ ok: false, reason: "not_a_student" });
  });
});

describe("on-site withdrawal", () => {
  it("student withdraws their own pending claim", async () => {
    const { ctx, rows } = seedCtx(STUDENT, {
      payment_records: [
        {
          id: "pay-1",
          invoice_id: "inv-1",
          student_id: "s-1",
          amount: 100,
          currency: "SYP",
          payment_method: "cash",
          status: "pending",
        },
      ],
    });
    const { deps, calls } = spies();
    await expect(withdrawOnsitePayment(ctx, "pay-1", deps)).resolves.toEqual({ ok: true });
    expect(calls.audit[0]).toMatchObject({ action: "payment_records.withdraw_on_site" });
    expect(rows["payment_records"]?.[0].status).toBe("withdrawn");
  });

  it("cannot withdraw a claim that is no longer pending", async () => {
    const { ctx } = seedCtx(STUDENT, {
      payment_records: [
        {
          id: "pay-1",
          invoice_id: "inv-1",
          student_id: "s-1",
          amount: 100,
          currency: "SYP",
          payment_method: "cash",
          status: "confirmed",
        },
      ],
    });
    const { deps } = spies();
    await expect(withdrawOnsitePayment(ctx, "pay-1", deps)).resolves.toEqual({
      ok: false,
      reason: "not_pending",
    });
  });
});

describe("finance queue and attestation", () => {
  const pendingClaim = {
    id: "pay-1",
    invoice_id: "inv-1",
    student_id: "s-1",
    amount: 300,
    currency: "SYP",
    payment_method: "cash",
    status: "pending",
    provider_metadata: { channel: "on_site", reference: "TX-9" },
    created_at: "2026-08-01T09:00:00Z",
  };

  function financeCtx(extraClaims: Row[] = []) {
    return seedCtx(FINANCE, {
      payment_records: [
        // Clone: the fake client mutates row objects in place across calls.
        { ...pendingClaim },
        {
          id: "pay-old",
          invoice_id: "inv-1",
          student_id: "s-1",
          amount: 200,
          currency: "SYP",
          payment_method: "cash",
          status: "confirmed",
        },
        ...extraClaims,
      ],
      profiles: [{ id: STUDENT, full_name_en: "Ahmad Khalil", full_name_ar: null }],
    });
  }

  it("finance sees only pending claims with student and invoice context", async () => {
    const { ctx } = financeCtx();
    const result = await listPendingOnsitePayments(ctx, { limit: 25, offset: 0 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: "pay-1",
      invoiceNumber: "INV-0001",
      studentNumber: "PIU-0001",
      studentName: "Ahmad Khalil",
      amount: 300,
      reference: "TX-9",
    });
  });

  it("students cannot read the finance queue", async () => {
    const { ctx } = seedCtx(STUDENT);
    const result = await listPendingOnsitePayments(ctx, { limit: 25, offset: 0 });
    expect(result).toEqual({ ok: false, reason: "forbidden" });
  });

  it("confirm stamps the verified amount, confirmer identity, and audits", async () => {
    const { ctx, rows } = financeCtx();
    const { deps, calls } = spies();
    const result = await confirmOnsitePayment(
      ctx,
      { paymentId: "pay-1", confirmedAmount: 250, note: "counted at desk" },
      deps,
    );
    expect(result).toEqual({ ok: true, paymentId: "pay-1" });
    const claim = rows["payment_records"]?.find((r: any) => r.id === "pay-1");
    expect(claim).toMatchObject({ status: "confirmed", amount: 250, confirmed_by: FINANCE });
    expect(calls.audit[0].metadata).toMatchObject({
      declared_amount: 300,
      confirmed_amount: 250,
      adjusted: true,
    });
  });

  it("confirm refuses when the invoice no longer has that room", async () => {
    const { ctx, rows } = financeCtx();
    rows["invoices"] = rows["invoices"].map((i: any) =>
      i.id === "inv-1" ? { ...i, paid_amount: 900 } : i,
    );
    const { deps } = spies();
    const result = await confirmOnsitePayment(
      ctx,
      { paymentId: "pay-1", confirmedAmount: 300 },
      deps,
    );
    expect(result).toEqual({
      ok: false,
      reason: "amount_exceeds_current_outstanding",
      outstanding: 100,
    });
  });

  it("confirm refuses when the invoice was cancelled after declaration", async () => {
    const { ctx, rows } = financeCtx();
    rows["invoices"] = rows["invoices"].map((i: any) =>
      i.id === "inv-1" ? { ...i, status: "cancelled" } : i,
    );
    const { deps } = spies();
    await expect(
      confirmOnsitePayment(ctx, { paymentId: "pay-1", confirmedAmount: 300 }, deps),
    ).resolves.toEqual({ ok: false, reason: "invoice_no_longer_payable" });
  });

  it("confirm is not a student action and cannot run twice", async () => {
    const { deps } = spies();
    const { ctx: studentCtx } = seedCtx(STUDENT);
    await expect(
      confirmOnsitePayment(studentCtx, { paymentId: "pay-1", confirmedAmount: 300 }, deps),
    ).resolves.toEqual({ ok: false, reason: "forbidden" });

    const { ctx } = financeCtx();
    const first = await confirmOnsitePayment(
      ctx,
      { paymentId: "pay-1", confirmedAmount: 300 },
      deps,
    );
    expect(first.ok).toBe(true);
    const second = await confirmOnsitePayment(
      ctx,
      { paymentId: "pay-1", confirmedAmount: 300 },
      deps,
    );
    expect(second).toEqual({ ok: false, reason: "not_pending" });
  });

  it("reject cancels the claim with a reason and notifies the student", async () => {
    const { ctx, rows } = financeCtx();
    const { deps, calls } = spies();
    const result = await rejectOnsitePayment(
      ctx,
      { paymentId: "pay-1", reason: "No transfer received" },
      deps,
    );
    expect(result).toEqual({ ok: true });
    const claim = rows["payment_records"]?.find((r: any) => r.id === "pay-1");
    expect(claim).toMatchObject({ status: "cancelled", failure_reason: "No transfer received" });
    expect(calls.notify).toEqual([expect.objectContaining({ userId: STUDENT, link: "/fees" })]);
    // Terminal: cannot reject or confirm again.
    await expect(
      rejectOnsitePayment(ctx, { paymentId: "pay-1", reason: "again" }, deps),
    ).resolves.toEqual({ ok: false, reason: "not_pending" });
  });
});
