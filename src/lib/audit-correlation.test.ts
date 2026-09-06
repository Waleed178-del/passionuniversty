/**
 * Build-time guard for plan §2.3 — correlation-id propagation.
 *
 * Audit rows written by database triggers must be traceable. This asserts the
 * database-side stamping exists (function + trigger, locked down), and that the
 * job runner still routes its writes through the correlation-aware client so a
 * scheduled tick's rows carry the tick's id.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

function allMigrationSql(): string {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .map((f) => readFileSync(join(MIGRATIONS_DIR, f), "utf8"))
    .join("\n")
    .toLowerCase();
}

describe("audit correlation stamping", () => {
  const sql = allMigrationSql();

  it("defines the correlation-id reader in the private schema", () => {
    expect(sql).toContain("function private.current_correlation_id()");
    expect(sql).toContain("request.headers");
  });

  it("falls back to a transaction-scoped id so trigger rows stay groupable", () => {
    expect(sql).toContain("'txid:'");
  });

  it("stamps audit_log before insert", () => {
    expect(sql).toContain("function public.audit_log_stamp_correlation()");
    expect(sql).toMatch(
      /create trigger audit_log_stamp_correlation_trg\s+before insert on public\.audit_log/,
    );
  });

  it("keeps the helpers out of the public API surface", () => {
    expect(sql).toContain(
      "revoke all on function private.current_correlation_id() from public, anon, authenticated",
    );
    expect(sql).toContain(
      "revoke all on function public.audit_log_stamp_correlation() from public, anon, authenticated",
    );
  });

  it("routes ops job writes through the correlation-aware client", () => {
    const jobs = readFileSync(join(process.cwd(), "src", "lib", "ops-jobs.server.ts"), "utf8");
    expect(jobs).toContain("adminForCorrelation");
    expect(jobs).toContain("currentJobCorrelationId = correlationId");
  });
});
