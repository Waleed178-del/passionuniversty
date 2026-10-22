import { describe, expect, it } from "vitest";
import { generateStudentPassword, provisionBlockReason } from "./admissions-provision";

describe("account creation for applicants", () => {
  it("is refused until the application has final acceptance", () => {
    for (const status of ["submitted", "under_review", "conditional_accept", "rejected"]) {
      expect(provisionBlockReason({ status, provisioned_user_id: null })).toBe("not_final_accept");
    }
  });
  it("is allowed once finally accepted and no account exists", () => {
    expect(provisionBlockReason({ status: "final_accept", provisioned_user_id: null })).toBeNull();
  });
  it("is refused a second time", () => {
    expect(provisionBlockReason({ status: "final_accept", provisioned_user_id: "u" })).toBe(
      "already_provisioned",
    );
  });
  it("generates a strong, distinct password with a letter and a digit", () => {
    const a = generateStudentPassword();
    const b = generateStudentPassword();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(16);
    expect(a).toMatch(/[A-Za-z]/);
    expect(a).toMatch(/\d/);
  });
});
