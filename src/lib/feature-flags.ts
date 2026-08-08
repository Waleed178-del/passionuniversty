/**
 * Build-time feature flags.
 *
 * A flag is the seam we use to retire a surface without deleting its code: the
 * schema, server logic, webhook and tests stay in the repository and keep being
 * type-checked, while every entry point refuses to run. Deleting the module
 * instead would lose the audited-safe settlement logic and force a rewrite when
 * the integration resumes.
 *
 * Flipping a flag to `true` is the only step needed to re-enable a surface;
 * grep for the flag name to see every gate it controls.
 */
export const FEATURE_FLAGS = {
  /**
   * ShamCash online payments (checkout, attempts ledger, reconciliation,
   * gateway webhook). Frozen: the gateway contract and merchant credentials are
   * not settled yet, so no student-facing checkout may be reachable. Invoices,
   * balances, manually recorded payments and receipts are unaffected.
   */
  onlinePayments: false,
} as const;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;

export function isFeatureEnabled(flag: FeatureFlag): boolean {
  return FEATURE_FLAGS[flag];
}

/** True when student-facing online checkout is live. */
export const onlinePaymentsEnabled = FEATURE_FLAGS.onlinePayments;
