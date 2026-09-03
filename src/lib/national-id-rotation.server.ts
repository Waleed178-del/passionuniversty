/**
 * National-ID key rotation (plan §1.9).
 *
 * Rotation is four steps, only the third of which is code:
 *   1. add `NATIONAL_ID_ENC_KEY_V<n>` as a project secret;
 *   2. set `NATIONAL_ID_KEY_VERSION=<n>` so new writes use it — old rows stay
 *      readable because decryption picks the key named by each ciphertext;
 *   3. this job re-encrypts the trailing rows in bounded batches, tracked by the
 *      `*_keyver` column;
 *   4. when every table reports zero trailing rows, retire the old secret.
 *
 * The normalised value is preserved, so the HMAC and last4 columns — and the
 * unique index built on the hash — are untouched. Rotating the HMAC key is a
 * separate, planned outage with an index rebuild; it is deliberately not here.
 */
import { logError, log } from "@/lib/log.server";
import { currentKeyVersion, resealNationalId } from "@/lib/national-id.server";

interface RotationTarget {
  table: "students" | "admissions" | "instructor_applications";
  encColumn: string;
  keyverColumn: string;
}

const TARGETS: RotationTarget[] = [
  { table: "students", encColumn: "national_id_enc", keyverColumn: "national_id_keyver" },
  {
    table: "admissions",
    encColumn: "applicant_national_id_enc",
    keyverColumn: "applicant_national_id_keyver",
  },
  {
    table: "instructor_applications",
    encColumn: "national_id_enc",
    keyverColumn: "national_id_keyver",
  },
];

/** Rows re-encrypted per run; the next tick picks up where this one stopped. */
const ROTATION_BATCH = 500;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Trailing-row count per table — the progress number the runbook checks. */
export async function rotationBacklog(): Promise<Record<string, number>> {
  const db = await admin();
  const target = currentKeyVersion();
  const out: Record<string, number> = {};
  for (const t of TARGETS) {
    const { count } = await db
      .from(t.table as never)
      .select("id", { count: "exact", head: true })
      .not(t.encColumn, "is", null)
      .lt(t.keyverColumn, target);
    out[t.table] = count ?? 0;
  }
  return out;
}

/**
 * Re-encrypts up to `ROTATION_BATCH` rows per table. Idempotent: a row already
 * on the active version is skipped, and a failed row is left for the next run
 * rather than aborting the batch (one unreadable ciphertext must not stall the
 * rotation of every other row).
 */
export async function rotateNationalIdKeys(): Promise<number> {
  const db = await admin();
  const target = currentKeyVersion();
  if (target <= 1) return 0; // nothing to rotate towards
  let rotated = 0;

  for (const t of TARGETS) {
    const { data, error } = await db
      .from(t.table as never)
      .select(`id,${t.encColumn}`)
      .not(t.encColumn, "is", null)
      .lt(t.keyverColumn, target)
      .limit(ROTATION_BATCH);
    if (error) {
      logError({
        event: "national_id.rotation_read_failed",
        detail: { table: t.table, message: error.message },
      });
      continue;
    }
    for (const row of (data ?? []) as unknown as Record<string, string>[]) {
      const id = row["id"]!;
      const sealed = row[t.encColumn];
      if (!sealed) continue;
      try {
        // AAD is the row id, so the ciphertext stays bound to this row.
        const next = await resealNationalId(sealed, id);
        if (!next) continue;
        const { error: writeError } = await db
          .from(t.table as never)
          .update({ [t.encColumn]: next.enc, [t.keyverColumn]: next.keyver } as never)
          .eq("id", id);
        if (writeError) throw writeError;
        rotated += 1;
      } catch (e) {
        logError({
          event: "national_id.rotation_row_failed",
          detail: { table: t.table, id, message: e instanceof Error ? e.message : String(e) },
        });
      }
    }
  }
  log({ event: "national_id.rotation_progress", detail: { target, rotated } });
  return rotated;
}
