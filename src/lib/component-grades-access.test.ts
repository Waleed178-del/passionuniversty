import { expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { saveComponentMarks } from "./component-grades.server";

const input = {
  enrollmentId: "44444444-4444-4444-8444-000000000001",
  practicalMax: 40,
  theoreticalMax: 60,
  practicalScore: 20,
  theoreticalScore: 40,
  released: true,
};
function context(roles: string[], teaching: object[], gradeCode: string | null = null) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const from = vi.fn((table: string) => {
    const result =
      table === "enrollments"
        ? { id: input.enrollmentId, course_id: "course", grade_code: gradeCode }
        : table === "user_roles"
          ? roles.map((role) => ({ role }))
          : teaching;
    const query = {
      select: () => query,
      eq: () => query,
      limit: () => Promise.resolve({ data: result, error: null }),
      maybeSingle: () => Promise.resolve({ data: result, error: null }),
      then: (resolve: (value: object) => unknown) =>
        Promise.resolve({ data: result, error: null }).then(resolve),
      upsert,
    };
    return query;
  });
  return {
    ctx: { userId: "teacher", supabase: { from } as unknown as SupabaseClient<Database> },
    upsert,
  };
}
it("refuses a teacher not assigned to the course before any marks write", async () => {
  const { ctx, upsert } = context(["teacher"], []);
  await expect(saveComponentMarks(ctx, input)).rejects.toThrow("forbidden");
  expect(upsert).not.toHaveBeenCalled();
});
it("allows the assigned course instructor to save the validated marks", async () => {
  const { ctx, upsert } = context(["teacher"], [{ id: "assignment" }]);
  await expect(saveComponentMarks(ctx, input)).resolves.toEqual({ ok: true });
  expect(upsert).toHaveBeenCalledWith(
    expect.objectContaining({ practical_score: 20, theoretical_score: 40, released: true }),
  );
});
it("does not replace an active special grade", async () => {
  const { ctx, upsert } = context(["staff"], [], "P");
  await expect(saveComponentMarks(ctx, input)).rejects.toThrow("special_grade_active");
  expect(upsert).not.toHaveBeenCalled();
});
