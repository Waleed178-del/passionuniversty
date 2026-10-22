/** Pure rules for turning an accepted application into a student account. */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Readable strong password: `Piu-` + 12 unambiguous chars + digit. */
export function generateStudentPassword(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const body = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `Piu-${body}7`;
}

/** Why an application cannot get an account yet, or null when it can. */
export function provisionBlockReason(app: {
  status: string;
  provisioned_user_id: string | null;
}): "already_provisioned" | "not_final_accept" | null {
  if (app.provisioned_user_id) return "already_provisioned";
  if (app.status !== "final_accept") return "not_final_accept";
  return null;
}
