/**
 * Guard for the "empty page vs refusal" failure mode (plan §2.6).
 *
 * A refused read that renders as an empty list is the worst kind of bug: the
 * user believes the data does not exist and the operator has nothing to search
 * for. Two things must therefore hold, and are enforced here rather than by
 * review:
 *
 *   1. every refusal thrown by a server function carries the caller's
 *      correlation id — so no `throw new Error(ErrorCode.FORBIDDEN)` anywhere;
 *   2. a refusal is recognisable to the client (`isDenial`), which is what
 *      escalates it to the route error boundary instead of an empty state.
 */
import { describe, expect, it } from "vitest";
import { globSync, readFileSync } from "node:fs";
import { deny } from "@/lib/deny";
import { ErrorCode, isDenial, parseServerError } from "@/lib/server-errors";

const BARE_THROW = /throw new Error\(ErrorCode\.(FORBIDDEN|UNAUTHORIZED)\)/;

/**
 * Refusals raised below the server-function boundary, where no handler context
 * (and therefore no correlation id) exists yet. Each is re-thrown by a handler
 * that does carry the id, or handled by the step-up dialog rather than a list.
 */
const NO_CONTEXT_AVAILABLE = [
  "src/lib/gdpr.ts", // pure precondition check on a request row
  "src/lib/mpa.server.ts", // approval-chain guard, called from handlers
  "src/lib/session-binding.server.ts", // session middleware; drives step-up
];

function sourceFiles(): string[] {
  return globSync("src/**/*.{ts,tsx}", { cwd: process.cwd() }).filter(
    (f) =>
      !f.includes(".test.") &&
      !f.endsWith("server-errors.ts") &&
      !f.endsWith("deny.ts") &&
      !NO_CONTEXT_AVAILABLE.includes(f.replaceAll("\\", "/")),
  );
}

describe("refusals are traceable", () => {
  it("finds source files to scan", () => {
    expect(sourceFiles().length).toBeGreaterThan(100);
  });

  it("throws no refusal without a correlation id", () => {
    const offenders = sourceFiles().filter((f) => BARE_THROW.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("embeds the correlation id in the thrown message", () => {
    try {
      deny(ErrorCode.FORBIDDEN, { correlationId: "cid-123" }, "not finance staff");
      throw new Error("should have thrown");
    } catch (error) {
      expect(parseServerError(error)).toEqual({
        code: ErrorCode.FORBIDDEN,
        correlationId: "cid-123",
      });
    }
  });

  it("still refuses cleanly when no correlation id is available", () => {
    try {
      deny(ErrorCode.UNAUTHORIZED, undefined);
      throw new Error("should have thrown");
    } catch (error) {
      expect(parseServerError(error)).toEqual({
        code: ErrorCode.UNAUTHORIZED,
        correlationId: null,
      });
    }
  });

  it("separates a refusal from an ordinary failure", () => {
    expect(isDenial(new Error(`${ErrorCode.FORBIDDEN}|cid-1`))).toBe(true);
    expect(isDenial(new Error(ErrorCode.UNAUTHORIZED))).toBe(true);
    expect(isDenial(new Error(ErrorCode.NOT_FOUND))).toBe(false);
    expect(isDenial(new Error("network down"))).toBe(false);
    expect(isDenial(undefined)).toBe(false);
  });
});
