/**
 * Trainer alias audit (Phase 5 gate).
 *
 * `trainer` is a permission alias for `teacher` until the training-centre phase
 * exists. The failure mode this test exists to prevent is silent: a role list
 * that names `"teacher"` but forgets `"trainer"` does not error — it just denies
 * a trainer access to grading, attendance or the assistant, and nobody notices
 * until a trainer complains.
 *
 * So: scan the source for role lists that mention teacher, and require trainer
 * beside it. Ownership-based checks (`teacher_id = auth.uid()`) are not role
 * lists and are ignored by construction, since they never name the role.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { TEACHING_ROLES, isTeachingRole } from "@/lib/roles";

const ROOT = join(process.cwd(), "src");

/** Files that legitimately enumerate the raw enum or seed one specific role. */
const EXEMPT = new Set([
  "lib/roles.ts", // defines the alias
  "lib/admin.functions.ts", // mirrors the app_role enum verbatim
  "lib/seed-demo.server.ts", // seeds named demo accounts
  "lib/dashboard.server.ts", // collapses trainer onto the teacher dashboard
  "integrations/supabase/types.ts", // generated
  "lib/trainer-alias.test.ts",
  "i18n/en.json",
  "i18n/ar.json",
]);

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, acc);
    else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".test.ts")) acc.push(full);
  }
  return acc;
}

/** Collects `[...]` literals that name the teacher role, one per match. */
function roleListsNamingTeacher(source: string): string[] {
  const lists: string[] = [];
  const re = /\[[^[\]]*"teacher"[^[\]]*\]/g;
  for (const match of source.matchAll(re)) lists.push(match[0]);
  return lists;
}

describe("trainer is a working alias for teacher", () => {
  it("recognises either teaching role", () => {
    expect(isTeachingRole(["trainer"])).toBe(true);
    expect(isTeachingRole(["teacher"])).toBe(true);
    expect(isTeachingRole(["student"])).toBe(false);
    expect(TEACHING_ROLES).toEqual(["teacher", "trainer"]);
  });

  it("has no role list that grants teacher without trainer", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(ROOT)) {
      const rel = file.slice(ROOT.length + 1).replaceAll("\\", "/");
      if (EXEMPT.has(rel)) continue;
      const source = readFileSync(file, "utf8");
      for (const list of roleListsNamingTeacher(source)) {
        if (!list.includes('"trainer"')) offenders.push(`${rel}: ${list.replace(/\s+/g, " ")}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("has no single-role equality test that would deny a trainer", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(ROOT)) {
      const rel = file.slice(ROOT.length + 1).replaceAll("\\", "/");
      if (EXEMPT.has(rel)) continue;
      const source = readFileSync(file, "utf8");
      // `role === "teacher"` in a permission branch fails closed for trainers.
      if (/(?:role|_role)\s*===\s*"teacher"/.test(source)) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });
});
