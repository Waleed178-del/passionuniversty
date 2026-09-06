/**
 * Key-rotation rehearsal (plan §1.9, Phase 1 exit gate).
 *
 * The gate is not "rotation code exists" — it is "rotation was rehearsed and
 * the old key can be retired without losing a single identifier". This test is
 * that rehearsal, run on every change: seal under v1, activate v2 while v1 is
 * still present, reseal, and prove that
 *
 *   - a v1 ciphertext stays readable throughout (no window of unreadable rows),
 *   - the resealed row is readable with v1 REMOVED — the retirement step,
 *   - the duplicate-detection hash and last4 are byte-identical, so the unique
 *     index and any partial-identifier lookup survive rotation untouched,
 *   - resealing is idempotent and row-bound (a ciphertext moved to another row
 *     fails instead of decrypting).
 */
import { afterEach, describe, expect, it } from "vitest";

const KEY_V1 = "rehearsal-enc-key-version-one-0123456789";
const KEY_V2 = "rehearsal-enc-key-version-two-9876543210";
const HMAC = "rehearsal-hmac-key-never-rotated-here-01";

const ROW_A = "11111111-1111-4111-8111-111111111111";
const ROW_B = "22222222-2222-4222-8222-222222222222";

/** Loads the crypto module against a specific env, since keys are read lazily. */
async function withEnv(env: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return import("@/lib/national-id.server");
}

const V1_ONLY = {
  NATIONAL_ID_ENC_KEY: KEY_V1,
  NATIONAL_ID_ENC_KEY_V2: undefined,
  NATIONAL_ID_KEY_VERSION: "1",
  NATIONAL_ID_HMAC_KEY: HMAC,
};
const BOTH_KEYS_V2_ACTIVE = {
  NATIONAL_ID_ENC_KEY: KEY_V1,
  NATIONAL_ID_ENC_KEY_V2: KEY_V2,
  NATIONAL_ID_KEY_VERSION: "2",
  NATIONAL_ID_HMAC_KEY: HMAC,
};
const V2_ONLY = {
  NATIONAL_ID_ENC_KEY: undefined,
  NATIONAL_ID_ENC_KEY_V2: KEY_V2,
  NATIONAL_ID_KEY_VERSION: "2",
  NATIONAL_ID_HMAC_KEY: HMAC,
};

afterEach(async () => {
  await withEnv(V1_ONLY);
});

describe("national-id key rotation rehearsal", () => {
  it("keeps v1 rows readable while v2 is the active write key", async () => {
    const v1 = await withEnv(V1_ONLY);
    const sealed = await v1.sealNationalId("01-2345-6789", ROW_A);
    expect(v1.sealedKeyVersion(sealed.enc)).toBe(1);

    const mid = await withEnv(BOTH_KEYS_V2_ACTIVE);
    // Step 2 of the runbook: new writes are v2, old rows are untouched.
    expect(mid.currentKeyVersion()).toBe(2);
    await expect(mid.openNationalId(sealed.enc, ROW_A)).resolves.toBe("0123456789");
  });

  it("survives retirement of the old key once the row is resealed", async () => {
    const v1 = await withEnv(V1_ONLY);
    const sealed = await v1.sealNationalId("0123456789", ROW_A);

    const mid = await withEnv(BOTH_KEYS_V2_ACTIVE);
    const resealed = await mid.resealNationalId(sealed.enc, ROW_A);
    expect(resealed?.keyver).toBe(2);

    // Step 4: the v1 secret is deleted. The resealed ciphertext must not care.
    const after = await withEnv(V2_ONLY);
    await expect(after.openNationalId(resealed!.enc, ROW_A)).resolves.toBe("0123456789");
  });

  it("leaves the duplicate hash and last4 unchanged, so indexes survive", async () => {
    const v1 = await withEnv(V1_ONLY);
    const before = await v1.sealNationalId("0123456789", ROW_A);
    const mid = await withEnv(BOTH_KEYS_V2_ACTIVE);
    const afterHash = await mid.hashNationalId("01 2345 6789");
    expect(afterHash).toBe(before.hash);
    expect(before.last4).toBe("6789");
  });

  it("is idempotent and row-bound", async () => {
    const mid = await withEnv(BOTH_KEYS_V2_ACTIVE);
    const sealed = await mid.sealNationalId("0123456789", ROW_A);
    // Already current: nothing to do, so the job can re-run safely.
    expect(await mid.resealNationalId(sealed.enc, ROW_A)).toBeNull();
    // Bound to its row by AAD: a ciphertext copied elsewhere does not open.
    await expect(mid.openNationalId(sealed.enc, ROW_B)).rejects.toThrow();
  });
});
