import { describe, expect, it } from "vitest";
import { pageList } from "@/lib/page-list";

describe("page numbers under a long list", () => {
  it("shows every page when there are few", () => {
    expect(pageList(1, 3)).toEqual([1, 2, 3]);
  });

  it("keeps the first, last and the pages around the current one", () => {
    expect(pageList(1, 12)).toEqual([1, 2, "…", 12]);
    expect(pageList(5, 12)).toEqual([1, "…", 4, 5, 6, "…", 12]);
    expect(pageList(12, 12)).toEqual([1, "…", 11, 12]);
  });

  it("doesn't hide a single page behind …", () => {
    expect(pageList(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });
});
