import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { buildZip } from "./zip";

const base64 = (text: string) => btoa(text);

describe("buildZip", () => {
  it("bundles base64 documents and text files together", () => {
    const zip = unzipSync(buildZip([
      { filename: "INV-2026-0001.pdf", base64: base64("pdf-bytes") },
      { filename: "fees-summary.csv", text: "a,b\r\n1,2" },
    ]));
    expect(Object.keys(zip).sort()).toEqual(["INV-2026-0001.pdf", "fees-summary.csv"]);
    expect(strFromU8(zip["INV-2026-0001.pdf"]!)).toBe("pdf-bytes");
    // The CSV keeps its Excel-friendly BOM inside the archive.
    expect(strFromU8(zip["fees-summary.csv"]!)).toBe("\uFEFFa,b\r\n1,2");
  });

  it("never lets a repeated name overwrite an earlier document", () => {
    const zip = unzipSync(buildZip([
      { filename: "RCP-1.pdf", base64: base64("first") },
      { filename: "RCP-1.pdf", base64: base64("second") },
      { filename: "RCP-1.pdf", base64: base64("third") },
    ]));
    expect(Object.keys(zip).sort()).toEqual(["RCP-1 (2).pdf", "RCP-1 (3).pdf", "RCP-1.pdf"]);
    expect(strFromU8(zip["RCP-1.pdf"]!)).toBe("first");
    expect(strFromU8(zip["RCP-1 (3).pdf"]!)).toBe("third");
  });
});
