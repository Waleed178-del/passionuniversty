import { describe, expect, it } from "vitest";
import { classifyMobileRequest, guardMobileApiResponse } from "./mobile-router-guard";

const html = () =>
  new Response("<!DOCTYPE html><html></html>", { headers: { "content-type": "text/html" } });

describe("mobile API routing guard", () => {
  it("accepts supported method on a known path", () => {
    expect(classifyMobileRequest("/api/mobile/v1/me", "GET")).toEqual({ kind: "known" });
    expect(classifyMobileRequest("/api/mobile/v1/notifications", "PATCH")).toEqual({
      kind: "known",
    });
    expect(
      classifyMobileRequest("/api/mobile/v1/assignments/abc-123/submissions", "POST"),
    ).toEqual({ kind: "known" });
  });

  it("reports unsupported methods with the allowed set", () => {
    expect(classifyMobileRequest("/api/mobile/v1/me", "POST")).toEqual({
      kind: "method_not_allowed",
      allow: ["GET"],
    });
  });

  it("reports unknown API paths", () => {
    expect(classifyMobileRequest("/api/mobile/v1/nope", "GET")).toEqual({ kind: "not_found" });
  });

  it("turns an SPA-shell fallthrough into a JSON envelope", async () => {
    const res = guardMobileApiResponse(
      new Request("http://x/api/mobile/v1/me", { method: "POST" }),
      html(),
    );
    expect(res?.status).toBe(405);
    expect(res?.headers.get("allow")).toBe("GET");
    expect(await res!.json()).toMatchObject({ ok: false, error: { code: "method_not_allowed" } });

    const missing = guardMobileApiResponse(new Request("http://x/api/mobile/v1/zzz"), html());
    expect(missing?.status).toBe(404);
  });

  it("never touches non-API paths or real JSON responses", () => {
    expect(guardMobileApiResponse(new Request("http://x/programs-info"), html())).toBeNull();
    expect(
      guardMobileApiResponse(
        new Request("http://x/api/mobile/v1/me"),
        Response.json({ ok: true, data: {} }),
      ),
    ).toBeNull();
  });
});
