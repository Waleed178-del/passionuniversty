/**
 * Live database authorization suite.
 *
 * The TypeScript guard tests mirror policy intent; THIS suite is the source of
 * truth: it talks to the real Postgres over PostgREST as `anon` and as a
 * seeded student, and asserts what the database actually allows.
 *
 * It only runs when explicitly enabled:
 *
 *   RUN_DB_AUTHZ=1 \
 *   DB_AUTHZ_STUDENT_EMAIL=student@example.com \
 *   DB_AUTHZ_STUDENT_PASSWORD=... \
 *   bunx vitest run src/lib/db-authz.live.test.ts
 *
 * The student account must be an ordinary enrolled student with no staff
 * roles. Without the env vars every test reports as skipped, so the normal
 * `vitest run` is unaffected.
 */
import { describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const RUN = process.env.RUN_DB_AUTHZ === "1";
import { readFileSync } from "node:fs";

/** Public client config: env first (non-empty), then the committed .env file. */
function publicEnv(name: string): string | undefined {
  const fromEnv = process.env[name];
  if (fromEnv) return fromEnv;
  try {
    const line = readFileSync(".env", "utf8")
      .split("\n")
      .find((l) => l.startsWith(`${name}=`));
    return (
      line
        ?.slice(name.length + 1)
        .trim()
        .replace(/^"|"$/g, "") || undefined
    );
  } catch {
    return undefined;
  }
}

const URL = publicEnv("VITE_SUPABASE_URL");
const KEY = publicEnv("VITE_SUPABASE_PUBLISHABLE_KEY") ?? publicEnv("VITE_SUPABASE_ANON_KEY");
const STUDENT_EMAIL = process.env.DB_AUTHZ_STUDENT_EMAIL;
const STUDENT_PASSWORD = process.env.DB_AUTHZ_STUDENT_PASSWORD;

const READY = RUN && !!URL && !!KEY;

function anonClient(): SupabaseClient {
  return createClient(URL!, KEY!, { auth: { persistSession: false } });
}

describe.skipIf(!READY)("database authorization (live anon)", () => {
  it("account-free applicants can read the active Fall 2026 intake", async () => {
    const { data, error } = await anonClient()
      .from("academic_terms")
      .select("id,name_ar,name_en")
      .eq("id", "11111111-1111-4111-8111-000000000002");
    expect(error).toBeNull();
    expect(data).toEqual([
      {
        id: "11111111-1111-4111-8111-000000000002",
        name_ar: "خريف 2026",
        name_en: "Fall 2026",
      },
    ]);
  });

  it("account-free applicants cannot read inactive intakes", async () => {
    const { data, error } = await anonClient()
      .from("academic_terms")
      .select("id")
      .eq("is_active", false);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("anon cannot read student records", async () => {
    const { data, error } = await anonClient().from("students").select("id").limit(5);
    // RLS hides rows; a missing GRANT would surface as an error instead.
    expect(error).toBeNull();
    expect(data ?? []).toHaveLength(0);
  });

  it("anon cannot read profiles", async () => {
    const { data, error } = await anonClient().from("profiles").select("id").limit(5);
    expect(error).toBeNull();
    expect(data ?? []).toHaveLength(0);
  });

  it("anon cannot insert enrollments", async () => {
    const { error } = await anonClient().from("enrollments").insert({
      student_id: "00000000-0000-4000-9000-000000000099",
      course_id: "00000000-0000-4000-9000-000000000098",
      term_id: "00000000-0000-4000-9000-000000000097",
    });
    expect(error).not.toBeNull();
  });

  it("national_id_registry is not reachable through the data API at all", async () => {
    const { error } = await anonClient().from("national_id_registry").select("*").limit(1);
    expect(error).not.toBeNull();
  });

  it("the prerequisite-group-items select used by coursePrereqGroups is valid", async () => {
    // Regression: the select once embedded enrollment_marks(*), a relation that
    // does not exist on prerequisite_group_items, so PostgREST answered with a
    // PGRST200 "could not find a relationship" error and enrolment into any
    // course with prerequisites crashed. As anon the table is not granted, so
    // a VALID select must fail with a permission error instead — anything
    // mentioning a missing relationship means the embed is broken again.
    const { error } = await anonClient()
      .from("prerequisite_group_items")
      .select(
        "id, group_id, prerequisite_course_id, min_grade_letter, is_corequisite, courses:prerequisite_course_id(code,title_ar,title_en)",
      )
      .limit(1);
    expect(error).not.toBeNull();
    expect(error!.message).not.toMatch(/relationship|embed/i);
  });
});

describe.skipIf(!READY || !STUDENT_EMAIL || !STUDENT_PASSWORD)(
  "database authorization (live student)",
  () => {
    async function studentClient(): Promise<{ client: SupabaseClient; userId: string }> {
      const client = anonClient();
      const { data, error } = await client.auth.signInWithPassword({
        email: STUDENT_EMAIL!,
        password: STUDENT_PASSWORD!,
      });
      if (error || !data.user) throw new Error(`student sign-in failed: ${error?.message}`);
      return { client, userId: data.user.id };
    }

    it("reads exactly its own profile row", async () => {
      const { client, userId } = await studentClient();
      const { data, error } = await client.from("profiles").select("id");
      expect(error).toBeNull();
      expect((data ?? []).every((r) => r.id === userId)).toBe(true);
    });

    it("cannot grant itself a role", async () => {
      const { client, userId } = await studentClient();
      const { error } = await client
        .from("user_roles")
        .insert({ user_id: userId, role: "super_admin" });
      expect(error).not.toBeNull();
    });

    it("cannot rewrite its locked identity fields (trigger reverts)", async () => {
      const { client, userId } = await studentClient();
      const { data: before } = await client
        .from("profiles")
        .select("full_name_en")
        .eq("id", userId)
        .maybeSingle();

      await client.from("profiles").update({ full_name_en: "FORGED NAME" }).eq("id", userId);

      const { data: after } = await client
        .from("profiles")
        .select("full_name_en")
        .eq("id", userId)
        .maybeSingle();
      expect(after?.full_name_en).toBe(before?.full_name_en ?? null);
    });

    it("sees no enrollments belonging to other students", async () => {
      const { client, userId } = await studentClient();
      const { data: me } = await client
        .from("students")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle();
      const { data, error } = await client.from("enrollments").select("student_id").limit(50);
      expect(error).toBeNull();
      if (me?.id) {
        expect((data ?? []).every((r) => r.student_id === me.id)).toBe(true);
      } else {
        expect(data ?? []).toHaveLength(0);
      }
    });

    it("still cannot reach national_id_registry", async () => {
      const { client } = await studentClient();
      const { error } = await client.from("national_id_registry").select("*").limit(1);
      expect(error).not.toBeNull();
    });
  },
);
