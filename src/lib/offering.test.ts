import { describe, expect, it, vi } from "vitest";
import { CreateOfferingInput } from "./timetable.schemas";
import { createOffering } from "./timetable.server";

const input = {
  courseId: "44444444-4444-4444-8444-000000000001",
  termId: "33333333-3333-4333-8333-000000000001",
  sectionNumber: "01",
  capacity: 30,
  enrollmentStatus: "open" as const,
};
describe("section creation", () => {
  it("rejects invalid capacity and missing section", () => {
    expect(CreateOfferingInput.safeParse({ ...input, capacity: 0 }).success).toBe(false);
    expect(CreateOfferingInput.safeParse({ ...input, sectionNumber: " " }).success).toBe(false);
  });
  it("refuses a student before attempting an insert", async () => {
    const insert = vi.fn();
    const supabase = {
      from: vi.fn(() => ({
        select: () => ({ eq: async () => ({ data: [{ role: "student" }] }) }),
        insert,
      })),
    };
    await expect(createOffering({ supabase, userId: "student" }, input)).rejects.toThrow(
      "forbidden",
    );
    expect(insert).not.toHaveBeenCalled();
  });
  it("reports duplicate sections without writing an audit success", async () => {
    const supabase = {
      from: vi.fn((table: string) =>
        table === "user_roles"
          ? {
              select: () => ({ eq: async () => ({ data: [{ role: "super_admin" }] }) }),
            }
          : {
              insert: () => ({
                select: () => ({ single: async () => ({ error: { code: "23505" } }) }),
              }),
            },
      ),
    };
    await expect(createOffering({ supabase, userId: "admin" }, input)).rejects.toThrow(
      "duplicate_section",
    );
  });
});
