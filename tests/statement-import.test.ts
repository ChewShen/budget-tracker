import { describe, expect, it } from "vitest";
import { reconcile, type Logged, type StatementLine } from "@/lib/reconcile";
import { choicesFor, defaultChoice, inboxRow, isSettled, planImport, statementLineRow } from "@/lib/statement-import";

// What importing a matched statement does. Made-up shops and amounts only.

const line = (date: string, amount: number, description: string, extra: Partial<StatementLine> = {}): StatementLine => ({
  account: "tng",
  date,
  amount,
  direction: "out",
  description,
  ...extra,
});

const lines = [
  line("2026-11-01", 9, "Kedai Kopi Contoh"), // logged
  line("2026-11-01", 6, "Kedai Runcit"), // waiting in the Inbox
  line("2026-11-02", 20.9, "Langganan Video"), // not logged
  line("2026-11-02", 15, "Restoran Contoh"), // logged two days earlier, no shop: check
  line("2026-11-03", 10, "Kafe Contoh"), // logged with a different amount: mismatch
  line("2026-11-03", 50, "Quick Reload Payment", { direction: "in", transfer: true }),
  line("2026-11-04", 100, "A FRIEND", { direction: "in" }),
];
const logged: Logged[] = [
  { id: "t1", kind: "expense", date: "2026-11-01", amount: 9, description: "Kopi" },
  { id: "i1", kind: "inbox", date: "2026-11-01", amount: 6, description: "KEDAI RUNCIT" },
  { id: "t2", kind: "expense", date: "2026-10-31", amount: 15, description: "Dinner" },
  { id: "t3", kind: "expense", date: "2026-11-03", amount: 12, description: "Kafe Contoh" },
];
const result = reconcile(lines, logged);
const fp = (i: number) => result.lines[i].fingerprint;

describe("importing a statement", () => {
  it("starts missing lines as going to the Inbox, and likely matches as the same expense", () => {
    expect(result.lines.map((r) => r.status)).toEqual(["matched", "matched", "missing", "check", "mismatch", "transfer", "money-in"]);
    expect(result.lines.map((r) => defaultChoice(r))).toEqual([null, null, "inbox", "same", "same", null, null]);
    expect(choicesFor(result.lines[2])).toEqual(["inbox", "skip"]);
    expect(choicesFor(result.lines[4])).toEqual(["same", "inbox"]);
  });

  it("remembers every line, linked to what it matched, and sends the missing to the Inbox", () => {
    const plan = planImport(result.lines, {});
    expect(plan.map((p) => [p.status, p.transactionId, p.inboxItemId])).toEqual([
      ["matched", "t1", null],
      ["matched", null, "i1"],
      ["inbox", null, null],
      ["matched", "t2", null],
      ["matched", "t3", null],
      ["set_aside", null, null],
      ["set_aside", null, null],
    ]);
  });

  it("follows your choices", () => {
    const plan = planImport(result.lines, { [fp(2)]: "skip", [fp(3)]: "inbox", [fp(4)]: "inbox" });
    expect(plan.slice(2, 5).map((p) => [p.status, p.transactionId])).toEqual([
      ["set_aside", null],
      ["inbox", null],
      ["inbox", null],
    ]);
  });

  it("leaves out lines imported before", () => {
    const again = reconcile(lines, logged, { seen: new Set([fp(0), fp(2)]) });
    expect(planImport(again.lines, {}).map((p) => p.fingerprint)).not.toContain(fp(2));
    expect(planImport(again.lines, {})).toHaveLength(5);
  });

  it("opens a line again when its Inbox item was dismissed or its expense deleted", () => {
    const row = { status: "inbox" as const, transaction_id: null, inbox_item_id: "i9", inbox_status: "pending" };
    expect(isSettled(row)).toBe(true); // waiting in the Inbox
    expect(isSettled({ ...row, inbox_status: "accepted" })).toBe(true); // added as an expense
    expect(isSettled({ ...row, inbox_status: "dismissed" })).toBe(false); // removed without adding
    expect(isSettled({ ...row, inbox_item_id: null, inbox_status: null })).toBe(false); // Inbox item deleted
    expect(isSettled({ ...row, status: "matched", inbox_item_id: null, transaction_id: null, inbox_status: null })).toBe(false); // expense deleted
    expect(isSettled({ ...row, status: "matched", inbox_item_id: null, transaction_id: "t1", inbox_status: null })).toBe(true);
    expect(isSettled({ ...row, status: "set_aside", inbox_item_id: null, inbox_status: null })).toBe(true); // skipped on purpose
  });

  it("starts a removed line on Skip, so importing again doesn't send it back unless you choose to", () => {
    const removed = new Set([fp(2)]);
    expect(defaultChoice(result.lines[2], true)).toBe("skip");
    expect(planImport(result.lines, {}, removed)[2].status).toBe("set_aside");
    expect(planImport(result.lines, { [fp(2)]: "inbox" }, removed)[2].status).toBe("inbox");
  });

  it("lets a line skipped before be sent to the Inbox later, but not money in or what's already added", () => {
    const again = reconcile(lines, logged, { seen: new Set(lines.map((_, i) => fp(i))) });
    const skipped = new Set([fp(2), fp(6)]); // a skipped expense, and money in set aside
    expect(choicesFor(again.lines[2], true)).toEqual(["skip", "inbox"]);
    expect(defaultChoice(again.lines[2], false, true)).toBe("skip");
    expect(choicesFor(again.lines[6], true)).toEqual([]); // money in stays as it is
    expect(choicesFor(again.lines[0], false)).toEqual([]); // matched to an expense: locked
    expect(planImport(again.lines, {}, new Set(), skipped)).toEqual([]); // nothing changes unless you choose
    const plan = planImport(again.lines, { [fp(2)]: "inbox", [fp(6)]: "inbox", [fp(0)]: "inbox" }, new Set(), skipped);
    expect(plan.map((p) => [p.fingerprint, p.status])).toEqual([[fp(2), "inbox"]]);
  });

  it("writes the rows the database takes", () => {
    const [, , missing] = planImport(result.lines, {});
    expect(inboxRow(missing.line)).toEqual({
      source: "statement",
      amount: 20.9,
      merchant: "Langganan Video",
      occurred_on: "2026-11-02",
      reference: null,
      account: "tng",
      raw_text: null,
    });
    expect(statementLineRow({ ...missing, inboxItemId: "new" })).toMatchObject({
      account: "tng",
      posted_on: "2026-11-02",
      amount: 20.9,
      direction: "out",
      status: "inbox",
      inbox_item_id: "new",
      transaction_id: null,
    });
  });
});
