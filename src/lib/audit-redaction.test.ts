/**
 * Audit-log redaction guard (plan §1.7 step 7, §2.1).
 *
 * `audit_log.metadata` is written from ~20 different server modules with the
 * service role, so an app-layer redact call at one call site proves nothing:
 * the next module added would leak an identifier straight past it. The
 * protection therefore lives in the database as a BEFORE INSERT/UPDATE trigger,
 * and this test pins that the trigger is still declared in the migration
 * history — a dropped trigger is a silent regression otherwise.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS = join(process.cwd(), "supabase", "migrations");

function migrationSql(): string {
  return readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .map((f) => readFileSync(join(MIGRATIONS, f), "utf8"))
    .join("\n");
}

describe("audit_log metadata redaction", () => {
  const sql = migrationSql().toLowerCase();

  it("declares the redaction helper in the private schema", () => {
    expect(sql).toContain("private.redact_audit_metadata");
  });

  it("wires the helper to audit_log as a before-write trigger", () => {
    expect(sql).toMatch(/create trigger audit_log_redact_metadata_trg/);
    expect(sql).toMatch(/before insert or update of metadata on public\.audit_log/);
  });

  it("keeps the helper unavailable to browser-facing roles", () => {
    expect(sql).toMatch(
      /revoke all on function private\.redact_audit_metadata\(jsonb\) from public, anon, authenticated/,
    );
  });
});
