import { describe, expect, it } from "vitest";
import {
  authGateState,
  authRedirectSearch,
  postAuthDestination,
  safeRedirectPath,
} from "./auth-redirect";

describe("safeRedirectPath", () => {
  it("accepts in-app paths with query strings", () => {
    expect(safeRedirectPath("/fees")).toBe("/fees");
    expect(safeRedirectPath("/requests?request=abc-123")).toBe("/requests?request=abc-123");
    expect(safeRedirectPath("/students/s1#details")).toBe("/students/s1#details");
  });

  it("rejects non-strings and empty values", () => {
    expect(safeRedirectPath(undefined)).toBeNull();
    expect(safeRedirectPath(null)).toBeNull();
    expect(safeRedirectPath(42)).toBeNull();
    expect(safeRedirectPath("")).toBeNull();
  });

  it("rejects absolute and protocol-relative URLs (open-redirect guard)", () => {
    expect(safeRedirectPath("https://evil.example/phish")).toBeNull();
    expect(safeRedirectPath("http://evil.example")).toBeNull();
    expect(safeRedirectPath("//evil.example")).toBeNull();
    expect(safeRedirectPath("javascript:alert(1)")).toBeNull();
  });

  it("rejects backslashes and control characters", () => {
    expect(safeRedirectPath("/\\evil.example")).toBeNull();
    expect(safeRedirectPath("/fees\nSet-Cookie: x")).toBeNull();
  });

  it("rejects loops back to the auth page", () => {
    expect(safeRedirectPath("/auth")).toBeNull();
    expect(safeRedirectPath("/auth?mode=signup")).toBeNull();
    expect(safeRedirectPath("/auth/callback")).toBeNull();
  });
});

describe("authRedirectSearch", () => {
  it("carries safe destinations and drops unsafe ones", () => {
    expect(authRedirectSearch("/fees")).toEqual({ redirect: "/fees" });
    expect(authRedirectSearch("https://evil.example")).toEqual({});
  });
});

describe("postAuthDestination", () => {
  it("prefers the stored redirect over every default", () => {
    expect(postAuthDestination("/fees", true)).toBe("/fees");
    expect(postAuthDestination("/fees", false)).toBe("/fees");
  });

  it("sends brand-new accounts to admissions, everyone else to the dashboard", () => {
    expect(postAuthDestination(null, true)).toBe("/admissions");
    expect(postAuthDestination(null, false)).toBe("/dashboard");
  });
});

describe("authGateState", () => {
  it("never reports authenticated before the session resolves", () => {
    expect(authGateState(true, null)).toBe("loading");
    expect(authGateState(true, { id: "u1" })).toBe("loading");
  });

  it("distinguishes anonymous from signed-in once resolved", () => {
    expect(authGateState(false, null)).toBe("unauthenticated");
    expect(authGateState(false, { id: "u1" })).toBe("authenticated");
  });
});
