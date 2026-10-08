/**
 * RLS policy contract test (cross-cutting standard, plan §"Testing").
 *
 * The live suite in `db-authz.live.test.ts` is the behavioural source of truth,
 * but it needs credentials and therefore skips in CI. This suite closes the gap
 * without a database: it reads the migration history — the actual source of the
 * schema — and asserts the three invariants that produce the "table silently
 * readable by anyone" and "empty page" failure modes:
 *
 *   1. every table created in `public` enables row level security;
 *   2. every such table either carries at least one policy or is declared
 *      service-role-only (RLS on + zero policies = deny all, which is the
 *      intended posture for ops-internal tables);
 *   3. every such table has explicit GRANTs, because Postgres default
 *      privileges do not reach PostgREST roles.
 *
 * A new table that forgets any of the three fails here, not in production.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

/**
 * Tables that are intentionally unreachable through the Data API: RLS is on and
 * no policy exists, so anon and authenticated are denied every row. Only the
 * service role (which bypasses RLS) and security-definer functions touch them.
 */
const SERVICE_ROLE_ONLY = new Set(["app_metric_increments", "job_leases"]);

function migrationSql(): string {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((f) => readFileSync(join(MIGRATIONS_DIR, f), "utf8")).join("\n");
}

const SQL = migrationSql().toLowerCase();

/** Tables created in `public` and never dropped again. */
function publicTables(sql: string): string[] {
  const created = new Set<string>();
  for (const m of sql.matchAll(
    /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.("?)([a-z0-9_]+)\1/g,
  )) {
    created.add(m[2]!);
  }
  for (const m of sql.matchAll(/drop\s+table\s+(?:if\s+exists\s+)?public\.("?)([a-z0-9_]+)\1/g)) {
    created.delete(m[2]!);
  }
  return [...created].sort();
}

const TABLES = publicTables(SQL);

function has(pattern: RegExp): boolean {
  return pattern.test(SQL);
}

describe("public schema RLS contract", () => {
  it("finds the migration history", () => {
    expect(TABLES.length).toBeGreaterThan(50);
  });

  it.each(TABLES)("%s enables row level security", (table) => {
    expect(
      has(
        new RegExp(
          `alter\\s+table\\s+(?:only\\s+)?public\\.("?)${table}\\1[\\s\\S]{0,80}?enable\\s+row\\s+level\\s+security`,
        ),
      ),
    ).toBe(true);
  });

  it.each(TABLES)("%s has a policy or is declared service-role-only", (table) => {
    const hasPolicy = has(
      new RegExp(`create\\s+policy[\\s\\S]{0,200}?on\\s+public\\.("?)${table}\\1[^a-z0-9_]`),
    );
    expect(hasPolicy || SERVICE_ROLE_ONLY.has(table)).toBe(true);
  });

  it.each(TABLES)("%s grants privileges explicitly", (table) => {
    expect(
      has(
        new RegExp(`grant[\\s\\S]{0,120}?on\\s+(?:table\\s+)?public\\.("?)${table}\\1[^a-z0-9_]`),
      ),
    ).toBe(true);
  });
});
