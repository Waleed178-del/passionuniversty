import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The audit proxy must behave exactly like the raw Postgrest builder for reads
 * and chaining, and must record exactly one audit entry per awaited write.
 */

type AuditArg = { data: { entity: string; action: string; entityId: string | null } };
const recordAudit = vi.fn(async (_args: AuditArg) => ({ ok: true }));

vi.mock("@/lib/admin.functions", () => ({
  recordAudit: (args: unknown) => recordAudit(args as AuditArg),
}));

interface Call {
  method: string;
  args: unknown[];
}

let calls: Call[] = [];
let result: { data: unknown; error: unknown } = { data: { id: "row-1" }, error: null };

function makeBuilder() {
  const builder: Record<string, unknown> = {
    then: (onFulfilled: (v: unknown) => unknown) => Promise.resolve(result).then(onFulfilled),
  };
  for (const method of [
    "insert",
    "update",
    "upsert",
    "delete",
    "select",
    "eq",
    "single",
    "order",
  ]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  return builder;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      calls.push({ method: "from", args: [table] });
      return makeBuilder();
    },
    auth: { getSession: async () => ({ data: { session: null } }) },
  },
}));

const { db } = await import("@/lib/db");

beforeEach(() => {
  calls = [];
  recordAudit.mockClear();
  result = { data: { id: "row-1" }, error: null };
});

describe("db()", () => {
  it("forwards the table name to supabase.from", () => {
    db("programs" as never);
    expect(calls[0]).toEqual({ method: "from", args: ["programs"] });
  });

  it("does not audit reads", async () => {
    await db("programs" as never).select("*");
    expect(recordAudit).not.toHaveBeenCalled();
  });

  it("records one audit entry for an awaited insert", async () => {
    await db("programs" as never).insert({ name_en: "CS" } as never);
    expect(recordAudit).toHaveBeenCalledTimes(1);
    const payload = recordAudit.mock.calls[0]![0]!;
    expect(payload.data.entity).toBe("programs");
    expect(payload.data.action).toBe("programs.create");
    expect(payload.data.entityId).toBe("row-1");
  });

  it("labels update, upsert and delete with the right operation", async () => {
    await db("courses" as never)
      .update({ credits: 3 } as never)
      .eq("id", "c1");
    await db("courses" as never)
      .delete()
      .eq("id", "c1");
    await db("courses" as never).upsert({ id: "c1" } as never);
    const actions = recordAudit.mock.calls.map((c) => c[0]!.data.action);
    expect(actions).toEqual(["courses.update", "courses.delete", "courses.update"]);
  });

  it("audits only once even through a long chain", async () => {
    await db("exams" as never)
      .update({ is_published: true } as never)
      .eq("id", "e1")
      .select("*")
      .single();
    expect(recordAudit).toHaveBeenCalledTimes(1);
  });

  it("does not audit a failed write", async () => {
    result = { data: null, error: { message: "denied" } };
    await db("exams" as never).insert({} as never);
    expect(recordAudit).not.toHaveBeenCalled();
  });

  it("returns the underlying postgrest result unchanged", async () => {
    const out = await db("exams" as never).insert({} as never);
    expect(out).toEqual({ data: { id: "row-1" }, error: null });
  });

  it("handles array results by auditing the first row id", async () => {
    result = { data: [{ id: "a" }, { id: "b" }], error: null };
    await db("exams" as never).insert([{}, {}] as never);
    const payload = recordAudit.mock.calls[0]![0]!;
    expect(payload.data.entityId).toBe("a");
  });

  it("still resolves when the audit call itself fails", async () => {
    recordAudit.mockRejectedValueOnce(new Error("audit down"));
    await expect(db("exams" as never).insert({} as never)).resolves.toEqual({
      data: { id: "row-1" },
      error: null,
    });
  });
});
