import { describe, expect, it } from "vitest";
import {
  lastFour,
  maskNationalId,
  normalizeNationalIdV1,
  toAsciiDigits,
  isPlausibleNationalId,
} from "@/lib/national-id";
import { redact, redactString } from "@/lib/redact";

describe("normalizeNationalIdV1", () => {
  it("converts Arabic-Indic and Extended Arabic-Indic digits", () => {
    expect(toAsciiDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toAsciiDigits("۰۱۲۳")).toBe("0123");
  });

  it("collapses separators, whitespace and direction marks to one canonical form", () => {
    const variants = [
      "01234567890",
      " 0123 4567-890 ",
      "0123.4567/890",
      "\u200e01234567890\u200f",
      "٠١٢٣٤٥٦٧٨٩٠",
    ];
    const normalized = variants.map(normalizeNationalIdV1);
    expect(new Set(normalized).size).toBe(1);
    expect(normalized[0]).toBe("01234567890");
  });

  it("preserves leading zeros and never truncates", () => {
    expect(normalizeNationalIdV1("000123456")).toBe("000123456");
  });

  it("rejects implausible lengths", () => {
    expect(isPlausibleNationalId(normalizeNationalIdV1("123"))).toBe(false);
    expect(isPlausibleNationalId(normalizeNationalIdV1("01234567890"))).toBe(true);
  });

  it("masks from last4 without needing the full value", () => {
    expect(lastFour("01234567890")).toBe("7890");
    expect(maskNationalId("7890")).toBe("•••••7890");
    expect(maskNationalId(null)).toBe("•••••");
  });
});

describe("redact", () => {
  it("removes sensitive fields recursively", () => {
    const out = redact({
      ok: "yes",
      nested: { national_id: "01234567890", applicantNationalId: "01234567890", token: "abc" },
    }) as Record<string, Record<string, string>>;
    expect(out["nested"]!["national_id"]).toBe("[redacted]");
    expect(out["nested"]!["applicantNationalId"]).toBe("[redacted]");
    expect(out["nested"]!["token"]).toBe("[redacted]");
    expect(out["ok"]).toBe("yes");
  });

  it("trips on bare identifier-length digit runs in free text", () => {
    expect(redactString("failed for 01234567890")).toBe("failed for [redacted]");
    expect(redactString("only 42 rows")).toBe("only 42 rows");
  });

  it("survives cycles and errors", () => {
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic["self"] = cyclic;
    expect(redact(cyclic)).toMatchObject({ a: 1, self: "[circular]" });
    const err = redact(new Error("id 01234567890")) as { message: string };
    expect(err.message).toBe("id [redacted]");
  });
});
