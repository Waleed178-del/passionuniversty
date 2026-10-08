/**
 * Office-hours RLS recursion guard.
 *
 * The slot read policy needs to know "does this student hold a booking on this
 * slot", and the host policy on bookings needs to know "does this teacher own
 * that slot". Expressing either as an inline EXISTS against the *other* table
 * makes the two policies reference each other, and Postgres aborts every read
 * with "infinite recursion detected in policy" — the office-hours page then
 * fails for everyone. Both sides must go through a SECURITY DEFINER helper in
 * the private schema, which is what this test pins.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS = join(process.cwd(), "supabase", "migrations");

function migrationSql(): string {
  return readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"))
    .join("\n")
    .toLowerCase();
}

describe("office hours policies", () => {
  const sql = migrationSql();

  it("declares both recursion-breaking helpers in the private schema", () => {
    expect(sql).toContain("private.has_office_hour_booking");
    expect(sql).toContain("private.owns_office_hour_slot");
  });

  it("keeps the helpers security definer so they bypass the peer policy", () => {
    for (const fn of ["has_office_hour_booking", "owns_office_hour_slot"]) {
      const decl = sql.slice(sql.indexOf(`function private.${fn}`));
      expect(decl.slice(0, 400)).toContain("security definer");
    }
  });

  it("routes the slot read policy through the helper, not an inline lookup", () => {
    const policy = sql.slice(sql.lastIndexOf('policy "members read bookable office hour slots"'));
    const body = policy.slice(0, 600);
    expect(body).toContain("private.has_office_hour_booking(auth.uid(), id)");
    expect(body).not.toContain("from public.office_hour_bookings");
  });

  it("routes the host booking policy through the helper", () => {
    const policy = sql.slice(sql.lastIndexOf('policy "slot owners manage office hour bookings"'));
    const body = policy.slice(0, 700);
    expect(body).toContain("private.owns_office_hour_slot(auth.uid(), slot_id)");
    expect(body).not.toContain("from public.office_hour_slots");
  });

  it("lets signed-in teaching staff evaluate the teaching-staff check", () => {
    expect(sql).toContain(
      "grant execute on function private.is_teaching_staff(uuid) to authenticated",
    );
  });
});
