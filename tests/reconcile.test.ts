import { describe, expect, it } from "vitest";
import { fingerprints, reconcile, sameMerchant, type Logged, type StatementLine } from "@/lib/reconcile";

// Matching statement lines to what's logged. Made-up shops and amounts only.

const out = (date: string, amount: number, description: string, extra: Partial<StatementLine> = {}): StatementLine => ({
  account: "ryt",
  date,
  amount,
  direction: "out",
  description,
  ...extra,
});
const expense = (id: string, date: string, amount: number, description = "", extra: Partial<Logged> = {}): Logged => ({
  id,
  kind: "expense",
  date,
  amount,
  description,
  ...extra,
});
const statuses = (r: ReturnType<typeof reconcile>) => r.lines.map((l) => [l.status, l.match?.id ?? null]);

describe("matching a statement to what's logged", () => {
  it("matches by reference first, even days apart", () => {
    const r = reconcile(
      [out("2026-11-06", 12.5, "DUITNOW KEDAI CONTOH", { reference: "2811-0042" })],
      [expense("a", "2026-11-03", 12.5, "Lunch", { reference: "28110042" })]
    );
    expect(r.lines[0]).toMatchObject({ status: "matched", why: "same reference" });
  });

  it("flags a different amount on the same reference", () => {
    const r = reconcile([out("2026-11-03", 18.4, "X", { reference: "R1" })], [expense("a", "2026-11-03", 14.8, "", { reference: "R1" })]);
    expect(r.lines[0].status).toBe("mismatch");
  });

  it("matches the same amount on the same day, shop or not", () => {
    const r = reconcile(
      [out("2026-11-04", 9.8, "POS KOPI SAMPLE KL"), out("2026-11-04", 4.2, "POS SOMEWHERE")],
      [expense("a", "2026-11-04", 9.8, "Kopi Sample"), expense("b", "2026-11-04", 4.2, "Bread")]
    );
    expect(r.lines.map((l) => [l.status, l.why])).toEqual([
      ["matched", "same amount, day and shop"],
      ["matched", "same amount and day"],
    ]);
  });

  it("matches a card charge that posted a few days late when the shop or card agrees, and asks otherwise", () => {
    const r = reconcile(
      [out("2026-11-06", 64, "CARD MYSHOP ONLINE"), out("2026-11-07", 30, "CARD SOMEWHERE"), out("2026-11-08", 22, "CARD OTHER")],
      [
        expense("shop", "2026-11-03", 64, "Myshop"),
        expense("card", "2026-11-05", 30, "Lunch", { account: "ryt" }),
        expense("guess", "2026-11-06", 22, "Dinner"),
      ]
    );
    expect(statuses(r)).toEqual([
      ["matched", "shop"],
      ["matched", "card"],
      ["check", "guess"],
    ]);
    expect(r.lines[2].why).toBe("same amount, 2 days apart");
  });

  it("doesn't reach further back than a card can be late", () => {
    const r = reconcile([out("2026-11-10", 64, "CARD MYSHOP")], [expense("a", "2026-11-05", 64, "Myshop")]);
    expect(r.lines[0].status).toBe("missing");
  });

  it("flags the same shop on the same day with a different amount", () => {
    const r = reconcile([out("2026-11-09", 18.4, "POS MAKAN DEMO")], [expense("a", "2026-11-09", 14.8, "Makan Demo")]);
    expect(r.lines[0]).toMatchObject({ status: "mismatch", why: "same shop, different amount" });
  });

  it("gives each logged expense to one line only: two identical coffees need two entries", () => {
    const r = reconcile(
      [out("2026-11-04", 5, "POS KOPI SAMPLE"), out("2026-11-04", 5, "POS KOPI SAMPLE")],
      [expense("a", "2026-11-04", 5, "Kopi")]
    );
    expect(statuses(r)).toEqual([
      ["matched", "a"],
      ["missing", null],
    ]);
  });

  it("prefers the closer match when two lines could claim the same expense", () => {
    const r = reconcile(
      [out("2026-11-05", 20, "CARD A"), out("2026-11-03", 20, "CARD B")],
      [expense("x", "2026-11-03", 20, "")]
    );
    expect(statuses(r)).toEqual([
      ["missing", null],
      ["matched", "x"],
    ]);
  });

  it("never matches an expense paid from another account", () => {
    const r = reconcile([out("2026-11-04", 9.8, "POS KOPI")], [expense("a", "2026-11-04", 9.8, "Kopi", { account: "publicbank" })]);
    expect(r.lines[0].status).toBe("missing");
  });

  it("counts an Inbox item waiting to be confirmed as already captured", () => {
    const r = reconcile(
      [out("2026-11-04", 9.8, "POS KOPI SAMPLE")],
      [{ id: "i", kind: "inbox", date: "2026-11-04", amount: 9.8, description: "KOPI SAMPLE", account: "ryt" }]
    );
    expect(r.lines[0]).toMatchObject({ status: "matched", match: { kind: "inbox" } });
  });

  it("sets aside money in, transfers to your own accounts, and lines imported before", () => {
    const lines = [
      { ...out("2026-11-25", 3100, "SALARY CREDIT"), direction: "in" as const },
      out("2026-11-07", 100, "TNG EWALLET RELOAD"),
      out("2026-11-11", 50, "DUITNOW PETROL EXAMPLE"),
      out("2026-11-12", 8, "POS OLD"),
    ];
    const seen = new Set([fingerprints(lines)[3]]);
    const r = reconcile(lines, [], { transferPatterns: ["TNG EWALLET"], seen });
    expect(r.lines.map((l) => l.status)).toEqual(["money-in", "transfer", "missing", "seen"]);
  });

  it("lists what was logged on this account but isn't on the statement, leaving cash alone", () => {
    const r = reconcile(
      [out("2026-11-01", 10, "POS A"), out("2026-11-30", 10, "POS B")],
      [
        expense("a", "2026-11-01", 10, "A"),
        expense("dup", "2026-11-15", 12, "Lunch", { account: "ryt" }),
        expense("cash", "2026-11-15", 6, "Nasi lemak"),
        expense("other-bank", "2026-11-15", 7, "", { account: "publicbank" }),
        expense("december", "2026-12-02", 9, "", { account: "ryt" }),
      ]
    );
    expect(r.onlyInApp.map((x) => x.id)).toEqual(["dup"]);
  });
});

describe("statement line fingerprints", () => {
  it("are the same every time the statement is read", () => {
    const lines = [out("2026-11-04", 9.8, "POS Kopi  Sample", { balance: 120.2 })];
    expect(fingerprints(lines)).toEqual(fingerprints([{ ...lines[0], description: "POS KOPI SAMPLE" }]));
    expect(fingerprints(lines)[0]).toBe("ryt|2026-11-04|-|980|POS KOPI SAMPLE|12020");
  });

  it("tell identical purchases on the same day apart", () => {
    const same = out("2026-11-04", 5, "POS KOPI");
    expect(fingerprints([same, same])).toEqual(["ryt|2026-11-04|-|500|POS KOPI|", "ryt|2026-11-04|-|500|POS KOPI|#2"]);
    const withBalance = [{ ...same, balance: 95 }, { ...same, balance: 90 }];
    expect(new Set(fingerprints(withBalance)).size).toBe(2);
  });
});

describe("same shop", () => {
  it("ignores how you paid and matches on a distinctive word", () => {
    expect(sameMerchant("DUITNOW QR TEALIVE SUNWAY 0042", "Tealive")).toBe(true);
    expect(sameMerchant("POS PURCHASE SDN BHD", "Payment Sdn Bhd")).toBe(false);
    expect(sameMerchant("CARD MYSHOP", null)).toBe(false);
  });
});
