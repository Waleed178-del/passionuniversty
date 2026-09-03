/**
 * Search classification (plan §1.6). These assertions pin the *boundary* of what
 * identifier search offers once the column is encrypted: exact match, last-4
 * shortlist, and nothing else. A future "just add substring search" change has
 * to delete a test that says why it is not there.
 */
import { describe, expect, it } from "vitest";
import { classifyNationalIdQuery } from "@/lib/national-id.server";

describe("classifyNationalIdQuery", () => {
  it("treats a full identifier as an exact HMAC probe", () => {
    expect(classifyNationalIdQuery("01234567890")).toBe("exact");
    expect(classifyNationalIdQuery("٠١٢٣٤٥٦٧٨٩٠")).toBe("exact");
    expect(classifyNationalIdQuery(" 0123-4567 890 ")).toBe("exact");
  });

  it("treats exactly four digits as a last-4 shortlist", () => {
    expect(classifyNationalIdQuery("1234")).toBe("last4");
  });

  it("refuses everything in between — no substring search", () => {
    expect(classifyNationalIdQuery("123")).toBe("none");
    expect(classifyNationalIdQuery("12345")).toBe("none");
    expect(classifyNationalIdQuery("Ahmad")).toBe("none");
    expect(classifyNationalIdQuery("")).toBe("none");
  });
});
