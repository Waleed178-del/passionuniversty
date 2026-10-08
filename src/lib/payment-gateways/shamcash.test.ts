import { describe, expect, it } from "vitest";
import { decryptPayload, encryptPayload } from "./shamcash-jwe";
import { isSafeCheckoutUrl, mapShamCashStatusId, shamCashCurrencyId } from "@/lib/payments";

// Random test key (32 bytes, base64) — not a real credential.
const KEY = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => (i * 7 + 3) % 256)));
const OTHER = btoa(
  String.fromCharCode(...Array.from({ length: 32 }, (_, i) => (i * 11 + 1) % 256)),
);

describe("ShamCash Direct JWE", () => {
  it("produces the five-part dir token with an empty key segment", async () => {
    const token = await encryptPayload(KEY, { billNo: "BN-1" });
    const parts = token.split(".");
    expect(parts).toHaveLength(5);
    expect(parts[1]).toBe("");
    expect(JSON.parse(atob(parts[0].replace(/-/g, "+").replace(/_/g, "/")))).toEqual({
      alg: "dir",
      enc: "A256GCM",
      cty: "json",
    });
  });

  it("round-trips and injects iat/exp five minutes apart", async () => {
    const claims = await decryptPayload(
      KEY,
      await encryptPayload(KEY, { billNo: "BN-1", statusId: 4 }),
    );
    expect(claims.billNo).toBe("BN-1");
    expect(Number(claims.exp) - Number(claims.iat)).toBe(300);
  });

  it("rejects a token sealed with another key", async () => {
    const token = await encryptPayload(OTHER, { billNo: "BN-1" });
    await expect(decryptPayload(KEY, token)).rejects.toThrow("authentication_failed");
  });

  it("rejects a tampered ciphertext", async () => {
    const parts = (await encryptPayload(KEY, { billNo: "BN-1", statusId: 3 })).split(".");
    const flipped = parts[3][0] === "A" ? "B" : "A";
    parts[3] = flipped + parts[3].slice(1);
    await expect(decryptPayload(KEY, parts.join("."))).rejects.toThrow();
  });

  it("rejects a replayed (expired) token", async () => {
    const old = Date.now() - 10 * 60_000;
    const token = await encryptPayload(KEY, { billNo: "BN-1" }, old);
    await expect(decryptPayload(KEY, token)).rejects.toThrow("expired");
  });

  it("rejects malformed tokens and wrong key sizes", async () => {
    await expect(decryptPayload(KEY, "a.b.c")).rejects.toThrow("malformed_token");
    await expect(encryptPayload(btoa("short"), {})).rejects.toThrow("32_bytes");
  });
});

describe("ShamCash mappings", () => {
  it("maps bill status ids", () => {
    expect(mapShamCashStatusId(4)).toBe("succeeded");
    expect(mapShamCashStatusId(3)).toBe("expired");
    expect(mapShamCashStatusId(1)).toBeNull();
    expect(mapShamCashStatusId(99)).toBeNull();
  });

  it("maps currencies and refuses unknown ones", () => {
    expect(shamCashCurrencyId("USD")).toBe(1);
    expect(shamCashCurrencyId("syp")).toBe(2);
    expect(shamCashCurrencyId("EUR")).toBeNull();
  });

  it("only allows https checkout links", () => {
    expect(isSafeCheckoutUrl("https://shamcash.example/pay")).toBe(true);
    expect(isSafeCheckoutUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeCheckoutUrl("/fees")).toBe(false);
  });
});
