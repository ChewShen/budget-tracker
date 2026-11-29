import { describe, expect, it } from "vitest";
import { groupRows, rowsAsText, type PdfTextItem } from "@/lib/pdf-rows";

// Turning a PDF page's text pieces into rows. Made-up statement text only.

const t = (str: string, x: number, y: number, width = str.length * 5): PdfTextItem => ({ str, x, y, width });

describe("statement text as rows", () => {
  it("puts pieces at the same height on one row, top to bottom and left to right", () => {
    const rows = groupRows(
      [
        t("12.50", 480, 700),
        t("03 Nov 2026", 40, 700.8),
        t("KEDAI CONTOH", 120, 699.5),
        t("04 Nov 2026", 40, 686),
        t("9.80", 480, 686),
        t("Date", 40, 730),
      ],
      1
    );
    expect(rows).toEqual([
      { page: 1, y: 730, cells: [{ x: 40, text: "Date" }] },
      { page: 1, y: 701, cells: [{ x: 40, text: "03 Nov 2026" }, { x: 120, text: "KEDAI CONTOH" }, { x: 480, text: "12.50" }] },
      { page: 1, y: 686, cells: [{ x: 40, text: "04 Nov 2026" }, { x: 480, text: "9.80" }] },
    ]);
  });

  it("joins pieces that touch into one cell, with a space where there's a small gap", () => {
    const rows = groupRows([t("KED", 120, 700, 15), t("AI", 135, 700, 10), t("CONTOH", 146, 700, 30), t("RM", 300, 700, 10)], 2);
    expect(rows[0].cells).toEqual([
      { x: 120, text: "KEDAI CONTOH" },
      { x: 300, text: "RM" },
    ]);
  });

  it("drops empty pieces and empty rows", () => {
    expect(groupRows([t(" ", 40, 700), t("", 50, 690)], 1)).toEqual([]);
  });

  it("writes rows as text to copy", () => {
    const rows = groupRows([t("03 Nov 2026", 40, 700), t("12.50", 480, 700)], 1);
    expect(rowsAsText(rows)).toBe("p1 y700 | x40 03 Nov 2026 | x480 12.50");
  });
});
