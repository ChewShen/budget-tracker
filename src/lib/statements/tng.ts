import { lineItems, type PdfPage, type PdfTextItem } from "@/lib/pdf-rows";
import type { StatementLine } from "@/lib/reconcile";

// Reads the "TNG WALLET TRANSACTION" table of a Touch 'n Go eWallet statement. Long cells
// (reference, description, details, sometimes the type) wrap onto extra lines under the date row,
// so a transaction starts at each date and the lines below it belong to it.

export interface TngLine extends StatementLine {
  type: string; // as printed, e.g. "DuitNow QR TNGD", "Reload"
  details?: string;
}

type Column = "date" | "status" | "type" | "reference" | "description" | "details" | "amount" | "balance";

// The first word of each header, in the order TnG prints them.
const HEADERS: [Column, RegExp][] = [
  ["date", /^date\b/i],
  ["status", /^status\b/i],
  ["type", /^transaction\b/i],
  ["reference", /^reference\b/i],
  ["description", /^description\b/i],
  ["details", /^details\b/i],
  ["amount", /^amount\b/i],
  ["balance", /^wallet\b/i],
];

interface Span {
  column: Column;
  start: number;
  end: number;
}

// Where TnG puts each column (in points, page upright), for pages without the header row.
const TNG_LAYOUT: Span[] = [
  { column: "date", start: 20, end: 75 },
  { column: "status", start: 80, end: 135 },
  { column: "type", start: 140, end: 225 },
  { column: "reference", start: 230, end: 290 },
  { column: "description", start: 295, end: 455 },
  { column: "details", start: 460, end: 640 },
  { column: "amount", start: 650, end: 717 },
  { column: "balance", start: 740, end: 817 },
];

const WRAP_GAP = 20; // a wrapped line sits this close under the one before it
const DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

// The header row's columns, from where each header word sits. Null if this line isn't the header.
function headerSpans(items: PdfTextItem[]): Span[] | null {
  const spans: Span[] = [];
  for (const item of items) {
    const text = item.str.trim();
    const hit = HEADERS.find(([, re]) => re.test(text));
    if (hit) spans.push({ column: hit[0], start: item.x, end: item.x + item.width });
    else if (spans.length) spans[spans.length - 1].end = item.x + item.width; // "Type", "(RM)", "Balance"
  }
  const found = new Set(spans.map((s) => s.column));
  return found.has("date") && found.has("amount") && found.has("balance") && found.has("reference") ? spans : null;
}

// The column a piece of text sits under: the header it overlaps most, else the nearest one.
// Amounts are right-aligned, so a big one can start left of its header but still overlaps it.
function columnOf(item: PdfTextItem, spans: Span[]): Column {
  const end = item.x + Math.max(item.width, 1);
  let best = spans[0];
  let bestScore = -Infinity;
  for (const s of spans) {
    const overlap = Math.min(end, s.end) - Math.max(item.x, s.start);
    if (overlap > bestScore) {
      best = s;
      bestScore = overlap;
    }
  }
  return best.column;
}

// TnG prints the type and the start of the reference as one piece of text: "DuitNow QR TNGD
// 20261101101", "Receive from Wallet20261104111". Splits off the number.
function splitTypeAndReference(item: PdfTextItem, spans: Span[]): [Column, string][] {
  const text = item.str.trim();
  const column = columnOf(item, spans);
  const m = column === "type" ? text.match(/^(.*?[^\d\s])\s*(\d{6,}\S*)$/) : null;
  return m ? [["type", m[1]], ["reference", m[2]]] : [[column, text]];
}

// "DUITNOW_RECEI" + "VEFROM" is one word cut in two; "Quick Reload Payment (via GO+" + "Balance)" isn't.
function joinWrapped(parts: string[], glue: "words" | "code"): string {
  return parts.reduce((all, part) => {
    if (!all) return part;
    const cutWord = glue === "code" || (!/\s/.test(all) && all === all.toUpperCase() && /^[A-Z0-9_]/.test(part));
    return all + (cutWord ? "" : " ") + part;
  }, "");
}

const money = (s: string): number | null => {
  const m = s.replace(/\s/g, "").match(/RM(-?[\d,]+\.\d{2})/i);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};

const isoDate = (s: string): string | null => {
  const m = s.match(DATE);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

const key = (s: string) => s.replace(/[\s_]/g, "").toUpperCase();
const MONEY_IN_TYPES = /RELOAD|RECEIVE|REFUND|CASHBACK|REWARD|CREDIT/;
// Moving money between your own pockets: reloading the wallet, or moving it to and from GO+.
const isTransfer = (type: string, description: string) => /^RELOAD$|CASHOUT|GO\+/.test(key(type)) || /GO\+/i.test(description);

interface Draft {
  page: number;
  y: number;
  cells: Partial<Record<Column, string[]>>;
}

// Null when the pages don't look like a TnG statement.
export function parseTng(pages: PdfPage[]): TngLine[] | null {
  // TnG's careline link in the footer, or its wallet id in references, when there's no header.
  const looksLikeTng = pages.some((p) => p.items.some((i) => /tngd\.my|TNGOW\d/i.test(i.str)));
  let spans: Span[] | null = looksLikeTng ? TNG_LAYOUT : null;
  let inWallet = true;
  let sawHeader = looksLikeTng;
  const drafts: Draft[] = [];
  let current: Draft | null = null;

  for (const { page, items } of pages) {
    current = null; // a transaction doesn't carry over a page break
    for (const line of lineItems(items)) {
      const text = line.items.map((i) => i.str.trim()).join(" ");
      const header = headerSpans(line.items);
      if (header) {
        spans = header;
        sawHeader = true;
        current = null;
        continue;
      }
      // A section title such as "TNG WALLET TRANSACTION" or "GO+ TRANSACTION": only the wallet's is read.
      // It starts at the left edge, where only dates sit inside the table.
      const atLeftEdge = !spans || line.items[0].x < spans[0].end;
      if (atLeftEdge && /TRANSACTIONS?$/i.test(text) && !DATE.test(line.items[0].str.trim())) {
        inWallet = /TNG WALLET/i.test(text);
        current = null;
        continue;
      }
      if (!spans || !inWallet) continue;

      const cells: Partial<Record<Column, string[]>> = {};
      for (const item of line.items)
        for (const [column, text] of splitTypeAndReference(item, spans)) (cells[column] ??= []).push(text);
      const joined = (c: Column) => (cells[c] ?? []).join(" ");

      if (isoDate(joined("date"))) {
        current = { page, y: line.y, cells: {} };
        drafts.push(current);
      } else if (!current || current.y - line.y > WRAP_GAP) {
        current = null; // a footer, a page number, or anything else that isn't a wrapped line
        continue;
      }
      for (const [c, parts] of Object.entries(cells) as [Column, string[]][]) (current.cells[c] ??= []).push(parts.join(" "));
      current.y = line.y;
    }
  }
  if (!sawHeader) return null;

  const parsed = drafts.flatMap((d) => {
    const get = (c: Column, glue: "words" | "code" = "words") => joinWrapped(d.cells[c] ?? [], glue).trim();
    const date = isoDate(d.cells.date?.[0] ?? "");
    const amount = money(get("amount"));
    if (!date || amount === null || !/^success/i.test(get("status"))) return []; // failed or reversed: never charged
    const type = get("type");
    const description = get("description");
    return [
      {
        type,
        date,
        amount: Math.abs(amount),
        balance: money(get("balance")),
        description,
        reference: get("reference", "code") || null,
        details: get("details", "code") || undefined,
      },
    ];
  });

  // Which way the money went: from how the balance moved, else from the type.
  const towards = (from: number | null | undefined, to: number | null | undefined, amount: number) => {
    if (from == null || to == null) return null;
    if (Math.abs(from + amount - to) < 0.005) return "in" as const;
    if (Math.abs(from - amount - to) < 0.005) return "out" as const;
    return null;
  };
  // The line before this one in time: above it, or below it if the statement lists newest first.
  const before = (i: number, newestFirst: boolean) => parsed[newestFirst ? i + 1 : i - 1];
  const fits = (newestFirst: boolean) =>
    parsed.filter((p, i) => towards(before(i, newestFirst)?.balance, p.balance, p.amount)).length;
  const newestFirst = fits(true) > fits(false);

  return parsed.map((p, i) => {
    const direction = towards(before(i, newestFirst)?.balance, p.balance, p.amount) ?? (MONEY_IN_TYPES.test(key(p.type)) ? "in" : "out");
    return { account: "tng", ...p, direction, transfer: isTransfer(p.type, p.description) || undefined };
  });
}
