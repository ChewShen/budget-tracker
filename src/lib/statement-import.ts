import type { LineResult, StatementLine } from "./reconcile";

// What importing a statement does, once it's matched against what's logged: which lines go to the
// Inbox, and what's remembered so the same statement adds nothing next time. Pure, so it's testable;
// the page does the saving.

// What you chose for a line the app couldn't settle on its own.
//   inbox: send it to the Inbox to add as an expense
//   same:  it's the expense it was matched with (a late card charge, a different amount you're fine with)
//   skip:  not an expense to log (it's remembered, so it isn't offered again)
export type Choice = "inbox" | "same" | "skip";

// A line imported before is settled while what it became is still there: set aside, an expense,
// or an Inbox item waiting or added. If you dismissed that Inbox item or deleted the expense, the
// line is open again (and starts on Skip, so it isn't sent back unless you choose to).
export interface RememberedLine {
  status: "matched" | "inbox" | "set_aside";
  transaction_id: string | null;
  inbox_item_id: string | null;
  inbox_status: string | null; // the linked Inbox item's status, if it still exists
}

export function isSettled(row: RememberedLine): boolean {
  if (row.status === "set_aside" || row.transaction_id) return true;
  return row.inbox_item_id != null && row.inbox_status !== "dismissed";
}

// A line you skipped in an earlier import can still be sent to the Inbox later. Money in and your
// own money moving were set aside on their own, so they stay as they are.
export const canReopen = (r: LineResult) => r.status === "seen" && r.line.direction === "out" && !r.line.transfer;

// The choice a line starts with, or null when there's nothing to choose. A line you removed since
// the last import, or skipped before, starts on Skip.
export function defaultChoice(r: LineResult, removed = false, skipped = false): Choice | null {
  if (r.status === "seen") return skipped && canReopen(r) ? "skip" : null;
  if (r.status === "missing") return removed ? "skip" : "inbox";
  if (r.status === "check" || r.status === "mismatch") return "same";
  return null;
}

// The choices each kind of line offers, in the order they're shown.
export function choicesFor(r: LineResult, skipped = false): Choice[] {
  if (r.status === "seen") return skipped && canReopen(r) ? ["skip", "inbox"] : [];
  if (r.status === "missing") return ["inbox", "skip"];
  if (r.status === "check" || r.status === "mismatch") return ["same", "inbox"];
  return [];
}

export interface PlannedLine {
  fingerprint: string;
  line: StatementLine;
  status: "matched" | "inbox" | "set_aside"; // as statement_lines stores it
  transactionId: string | null;
  inboxItemId: string | null; // an Inbox item it matched; a new one's id is filled in when it's saved
}

export function planImport(
  results: LineResult[],
  choices: Record<string, Choice | undefined>,
  removed: Set<string> = new Set(),
  skipped: Set<string> = new Set()
): PlannedLine[] {
  return results.flatMap((r): PlannedLine[] => {
    // Imported before: left as it is, unless you now send a skipped line to the Inbox.
    if (r.status === "seen") {
      const reopen = skipped.has(r.fingerprint) && canReopen(r) && choices[r.fingerprint] === "inbox";
      return reopen ? [{ fingerprint: r.fingerprint, line: r.line, status: "inbox", transactionId: null, inboxItemId: null }] : [];
    }
    const choice = choices[r.fingerprint] ?? defaultChoice(r, removed.has(r.fingerprint));
    const base = { fingerprint: r.fingerprint, line: r.line, transactionId: null, inboxItemId: null };
    if (r.status === "money-in" || r.status === "transfer" || choice === "skip") return [{ ...base, status: "set_aside" }];
    if (choice === "inbox" || !r.match) return [{ ...base, status: "inbox" }];
    return [
      {
        ...base,
        status: "matched",
        transactionId: r.match.kind === "expense" ? r.match.id : null,
        inboxItemId: r.match.kind === "inbox" ? r.match.id : null,
      },
    ];
  });
}

// A line sent to the Inbox, as an inbox_items row. No raw text: there's nothing to read again, and
// no time of day, so the Inbox won't guess a meal from it.
export function inboxRow(line: StatementLine) {
  return {
    source: "statement",
    amount: line.amount,
    merchant: line.description || null,
    occurred_on: line.date,
    reference: line.reference || null,
    account: line.account,
    raw_text: null,
  };
}

// A planned line as a statement_lines row.
export function statementLineRow(p: PlannedLine) {
  return {
    account: p.line.account,
    fingerprint: p.fingerprint,
    posted_on: p.line.date,
    amount: p.line.amount,
    direction: p.line.direction,
    description: p.line.description || null,
    reference: p.line.reference || null,
    status: p.status,
    transaction_id: p.transactionId,
    inbox_item_id: p.inboxItemId,
  };
}
