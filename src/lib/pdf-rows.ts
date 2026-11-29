// Reads the text of a PDF statement as rows, the way a parser sees it: each row is the pieces of
// text at one height on the page, left to right, with where each piece starts. Runs in the
// browser only; the file never leaves the device.

export interface PdfTextItem {
  str: string;
  x: number;
  y: number; // from the bottom of the page, as PDFs measure it
  width: number;
}

export interface PdfCell {
  x: number;
  text: string;
}

export interface PdfRow {
  page: number;
  y: number;
  cells: PdfCell[];
}

const ROW_TOLERANCE = 2.5; // pieces this close in height are on the same line
const SAME_CELL_GAP = 2; // pieces closer than this sideways are one word or phrase

export interface PdfPage {
  page: number;
  items: PdfTextItem[];
}

// One page's text pieces as lines, top to bottom, each line's pieces left to right.
export function lineItems(items: PdfTextItem[]): { y: number; items: PdfTextItem[] }[] {
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: { y: number; items: PdfTextItem[] }[] = [];
  for (const item of sorted) {
    const line = lines.find((r) => Math.abs(r.y - item.y) <= ROW_TOLERANCE);
    if (line) line.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  for (const line of lines) line.items.sort((a, b) => a.x - b.x);
  return lines.sort((a, b) => b.y - a.y);
}

// Groups one page's text pieces into rows, top to bottom, and joins pieces that touch.
export function groupRows(items: PdfTextItem[], page: number): PdfRow[] {
  return lineItems(items)
    .map((r) => {
      const cells: (PdfCell & { end: number })[] = [];
      for (const item of r.items) {
        const last = cells[cells.length - 1];
        const gap = last ? item.x - last.end : Infinity;
        if (last && gap < SAME_CELL_GAP) {
          last.text += (gap > 0.5 && !last.text.endsWith(" ") && !item.str.startsWith(" ") ? " " : "") + item.str;
          last.end = item.x + item.width;
        } else cells.push({ x: item.x, text: item.str, end: item.x + item.width });
      }
      return {
        page,
        y: Math.round(r.y),
        cells: cells.map((c) => ({ x: Math.round(c.x), text: c.text.replace(/\s+/g, " ").trim() })).filter((c) => c.text),
      };
    })
    .filter((r) => r.cells.length);
}

// Rows as plain text, one per line: "p1 y712 | x40 03 Nov 2026 | x120 KEDAI CONTOH | x480 12.50".
export function rowsAsText(rows: PdfRow[]): string {
  return rows.map((r) => [`p${r.page} y${r.y}`, ...r.cells.map((c) => `x${c.x} ${c.text}`)].join(" | ")).join("\n");
}

export class PdfPasswordError extends Error {
  constructor(public wrong: boolean) {
    super(wrong ? "That password didn't open it." : "This PDF has a password.");
  }
}

// Opens a PDF (with its password, if it has one) and returns every page's text pieces.
export async function readPdfPages(data: ArrayBuffer, password?: string): Promise<PdfPage[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc ||= new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data), password, isEvalSupported: false }).promise;
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err?.name === "PasswordException") throw new PdfPasswordError(err.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD);
    throw e;
  }
  try {
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      // Positions as the page is shown, so a page stored sideways (TnG's are) reads upright.
      const view = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const it of content.items)
        if ("str" in it) {
          const [, , , , x, top] = pdfjs.Util.transform(view.transform, it.transform);
          items.push({ str: it.str, x, y: view.height - top, width: it.width });
        }
      pages.push({ page: n, items });
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}
