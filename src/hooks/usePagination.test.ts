import { describe, expect, it } from "vitest";
import { paginationMeta, rangeFor, DEFAULT_PAGE_SIZE } from "./usePagination";

describe("paginationMeta", () => {
  it("derives page count and neighbours from a total", () => {
    const meta = paginationMeta(2, 20, 45);
    expect(meta.totalPages).toBe(3);
    expect(meta.hasPrev).toBe(true);
    expect(meta.hasNext).toBe(true);
  });

  it("reports a single page when the total fits", () => {
    const meta = paginationMeta(1, 20, 5);
    expect(meta.totalPages).toBe(1);
    expect(meta.hasNext).toBe(false);
    expect(meta.hasPrev).toBe(false);
  });

  it("never reports zero pages for an empty list", () => {
    expect(paginationMeta(1, 20, 0).totalPages).toBe(1);
  });

  it("has no next page on the last page", () => {
    expect(paginationMeta(3, 20, 45).hasNext).toBe(false);
  });
});

describe("rangeFor", () => {
  it("returns inclusive bounds for page 1", () => {
    expect(rangeFor(1, 20)).toEqual([0, 19]);
  });

  it("offsets by whole pages", () => {
    expect(rangeFor(3, 10)).toEqual([20, 29]);
  });

  it("uses the default page size consistently", () => {
    expect(rangeFor(2, DEFAULT_PAGE_SIZE)).toEqual([DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE * 2 - 1]);
  });
});
