import { describe, expect, it } from "vitest";
import type { PdfPage, PdfTextItem } from "@/lib/pdf-rows";
import { parseTng } from "@/lib/statements/tng";
import { reconcile } from "@/lib/reconcile";

// A made-up TnG statement laid out like the real one: same columns, long cells wrapped onto the
// lines below. Names, shops and numbers are invented.

const X = { date: 8, status: 70, type: 132, reference: 227, description: 294, details: 466, amount: 692, balance: 770 };
const t = (str: string, x: number, y: number, width = str.length * 5): PdfTextItem => ({ str, x, y, width });
// Right-aligned like the statement: the text ends where its header ends.
const right = (str: string, headerEnd: number, y: number) => t(str, headerEnd - str.length * 5, y);

const header = (y: number) => [
  t("Date", X.date, y),
  t("Status", X.status, y),
  t("Transaction Type", X.type, y, 85),
  t("Reference", X.reference, y),
  t("Description", X.description, y),
  t("Details", X.details, y),
  t("Amount (RM)", X.amount, y, 58),
  t("Wallet Balance", X.balance, y, 72),
];

// One transaction: each cell's wrapped lines go 10 apart, under the date row.
function tx(y: number, cells: { date: string; status?: string; type: string[]; ref: string[]; desc: string[]; details: string[]; amount: string; balance: string }) {
  const lines = (parts: string[], x: number) => parts.map((p, i) => t(p, x, y - i * 10));
  return [
    t(cells.date, X.date, y),
    t(cells.status ?? "Success", X.status, y),
    ...lines(cells.type, X.type),
    ...lines(cells.ref, X.reference),
    ...lines(cells.desc, X.description),
    ...lines(cells.details, X.details),
    right(cells.amount, X.amount + 58, y),
    right(cells.balance, X.balance + 72, y),
  ];
}

const statement: PdfPage[] = [
  {
    page: 1,
    items: [
      t("Statement for SOMEONE", 8, 780),
      t("TNG WALLET TRANSACTION", 8, 720),
      ...header(705),
      ...tx(690, {
        date: "1/11/2026",
        type: ["Reload"],
        ref: ["20261101101", "10000010000", "TNGOW3MY1", "00000000001", "111"],
        desc: ["Quick Reload Payment (via GO+", "Balance)"],
        details: ["2026110113100300000000000000", "1"],
        amount: "RM10.60",
        balance: "RM10.60",
      }),
      ...tx(635, {
        date: "1/11/2026",
        type: ["DuitNow QR TNGD"],
        ref: ["20261101101", "10000010000", "TNGOW3MY1", "00000000002", "222"],
        desc: ["Kedai Kopi Contoh"],
        details: ["2026110112110000000000000000", "2"],
        amount: "RM10.60",
        balance: "RM0.00",
      }),
      ...tx(580, {
        date: "1/11/2026",
        type: ["DUITNOW_RECEI", "VEFROM"],
        ref: ["20261101111", "21700010100", "00000000003", "333"],
        desc: ["A FRIEND"],
        details: ["20261101101100000000000TNGOW3", "MY000000000000003"],
        amount: "RM1,230.00",
        balance: "RM1,230.00",
      }),
      ...tx(530, {
        date: "2/11/2026",
        status: "Failed",
        type: ["DuitNow QR TNGD"],
        ref: ["20261102000"],
        desc: ["Kedai Gagal"],
        details: ["4"],
        amount: "RM5.00",
        balance: "RM1,230.00",
      }),
      ...tx(510, {
        date: "2/11/2026",
        type: ["eWallet Cash Out"],
        ref: ["20261102131", "00300000005"],
        desc: ["Via eWallet to GO+"],
        details: ["2026110213100400000000000005"],
        amount: "RM1,200.00",
        balance: "RM30.00",
      }),
      t("Page 1 of 2", 8, 40),
    ],
  },
  {
    page: 2,
    items: [
      ...header(760),
      ...tx(745, {
        date: "3/11/2026",
        type: ["Payment"],
        ref: ["20261103000", "00000000006"],
        desc: ["Kedai Runcit", "Contoh Sdn Bhd"],
        details: ["6"],
        amount: "RM4.50",
        balance: "RM25.50",
      }),
      t("GO+ TRANSACTION", 8, 690),
      ...header(675),
      ...tx(660, { date: "3/11/2026", type: ["Cash In"], ref: ["7"], desc: ["Not the wallet"], details: ["7"], amount: "RM9.99", balance: "RM9.99" }),
    ],
  },
];

describe("reading a TnG statement", () => {
  const lines = parseTng(statement)!;

  it("finds each wallet transaction once, joining the lines its cells wrap onto", () => {
    expect(lines.map((l) => [l.date, l.type, l.description, l.amount, l.direction])).toEqual([
      ["2026-11-01", "Reload", "Quick Reload Payment (via GO+ Balance)", 10.6, "in"],
      ["2026-11-01", "DuitNow QR TNGD", "Kedai Kopi Contoh", 10.6, "out"],
      ["2026-11-01", "DUITNOW_RECEIVEFROM", "A FRIEND", 1230, "in"],
      ["2026-11-02", "eWallet Cash Out", "Via eWallet to GO+", 1200, "out"],
      ["2026-11-03", "Payment", "Kedai Runcit Contoh Sdn Bhd", 4.5, "out"],
    ]);
  });

  it("keeps references and details whole and reads the balance", () => {
    expect(lines[1]).toMatchObject({
      account: "tng",
      reference: "2026110110110000010000TNGOW3MY100000000002222",
      details: "20261101121100000000000000002",
      balance: 0,
    });
  });

  it("marks moving money to and from GO+ as between your own accounts", () => {
    expect(lines.map((l) => l.transfer ?? false)).toEqual([true, false, false, true, false]);
  });

  it("works out which way the money went when the newest is listed first", () => {
    const row = (y: number, date: string, type: string, amount: string, balance: string) =>
      tx(y, { date, type: [type], ref: ["1"], desc: ["Someone"], details: ["1"], amount, balance });
    const flipped = parseTng([
      {
        page: 1,
        items: [
          ...header(705),
          ...row(690, "3/11/2026", "Payment", "RM3.00", "RM17.00"),
          ...row(660, "2/11/2026", "Transfer", "RM5.00", "RM20.00"), // money in, though the type doesn't say so
          ...row(630, "1/11/2026", "Reload", "RM15.00", "RM15.00"),
        ],
      },
    ])!;
    expect(flipped.map((l) => l.direction)).toEqual(["out", "in", "in"]);
  });

  it("reads pages without the header row, where the type and the reference's start are one piece", () => {
    // Positions as TnG prints them; the careline link in the footer says it's TnG.
    const row = (y: number, typeAndRef: string, desc: string, amount: string, amountX: number, balance: string, balanceX: number) => [
      t("2/11/2026", 20, y),
      t("Success", 80, y),
      t(typeAndRef, 140, y, 151),
      t("10000010000", 230, y - 12),
      t(desc, 295, y),
      t("2026110213100300000000000000", 460, y),
      t(amount, amountX, y, 35),
      t(balance, balanceX, y, 35),
    ];
    const lines = parseTng([
      {
        page: 2,
        items: [
          ...row(566, "Receive from Wallet20261102111", "A FRIEND", "RM12.00", 676, "RM12.00", 776),
          ...row(508, "DuitNow QR TNGD 20261102101", "Kedai Contoh", "RM4.00", 682, "RM8.00", 782),
          t("*This is a system generated email. For further enquiry, see https://tngd.my/careline-webform", 20, 40, 600),
        ],
      },
    ])!;
    expect(lines.map((l) => [l.type, l.reference, l.description, l.amount, l.direction])).toEqual([
      ["Receive from Wallet", "2026110211110000010000", "A FRIEND", 12, "in"],
      ["DuitNow QR TNGD", "2026110210110000010000", "Kedai Contoh", 4, "out"],
    ]);
  });

  it("says when the PDF isn't a TnG statement", () => {
    expect(parseTng([{ page: 1, items: [t("Some other bank", 8, 700), t("03 Nov 2026", 8, 680)] }])).toBeNull();
  });

  it("leaves only the spending for matching", () => {
    const r = reconcile(lines, [{ id: "a", kind: "inbox", date: "2026-11-01", amount: 10.6, description: "Kedai Kopi Contoh" }]);
    expect(r.lines.map((l) => l.status)).toEqual(["transfer", "matched", "money-in", "transfer", "missing"]);
  });
});
