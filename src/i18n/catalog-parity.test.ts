import { describe, expect, it } from "vitest";
import ar from "./ar.json";
import en from "./en.json";

/** Flattens a catalogue into dotted key paths, ignoring array contents. */
function paths(node: unknown, prefix = ""): string[] {
  if (node === null || typeof node !== "object" || Array.isArray(node)) {
    return prefix ? [prefix] : [];
  }
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) =>
    paths(value, prefix ? `${prefix}.${key}` : key),
  );
}

describe("translation catalogues", () => {
  it("hold exactly the same key set in Arabic and English", () => {
    const arKeys = new Set(paths(ar));
    const enKeys = new Set(paths(en));
    const missingInEn = [...arKeys].filter((key) => !enKeys.has(key)).sort();
    const missingInAr = [...enKeys].filter((key) => !arKeys.has(key)).sort();
    expect({ missingInEn, missingInAr }).toEqual({
      missingInEn: [],
      missingInAr: [],
    });
  });

  it("has no empty string values", () => {
    for (const [label, catalog] of [
      ["ar", ar],
      ["en", en],
    ] as const) {
      const empties = paths(catalog).filter((key) => {
        const value = key
          .split(".")
          .reduce<unknown>(
            (node, part) =>
              node && typeof node === "object"
                ? (node as Record<string, unknown>)[part]
                : undefined,
            catalog,
          );
        return typeof value === "string" && value.trim() === "";
      });
      expect(empties, label).toEqual([]);
    }
  });
});
