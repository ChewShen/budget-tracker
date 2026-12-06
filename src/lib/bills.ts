import { format, getDaysInMonth, parseISO } from "date-fns";
import { RecurringBill, Tag, Transaction } from "./types";
import { billActiveIn, planShortfall } from "./instalments";

export const AUTO_BILL_NOTE = "Auto-added monthly bill";

// A bill's due date in a given month (YYYY-MM); due days past the month's end fall on its last day.
export function dueDateIn(month: string, dueDay: number): string {
  const days = getDaysInMonth(parseISO(`${month}-01`));
  return `${month}-${String(Math.min(dueDay, days)).padStart(2, "0")}`;
}

export const canAutoLog = (b: Pick<RecurringBill, "expected_amount" | "due_day">) =>
  Boolean(b.expected_amount && b.due_day);

// Expenses the daily job would add today: active auto bills that are due this month
// and have no expense with their tag yet. Mirrors public.auto_log_bills() in
// scripts/migrations/2026-09-28_auto_bills.sql (used in local-only mode, which has no scheduler).
export function dueAutoBills(
  bills: RecurringBill[],
  tags: Tag[],
  transactions: Transaction[],
  today: Date = new Date()
): Omit<Transaction, "id">[] {
  const todayStr = format(today, "yyyy-MM-dd");
  const month = todayStr.slice(0, 7);
  return bills.flatMap((bill) => {
    if (!bill.is_active || !bill.auto_log || !bill.expected_amount || !bill.due_day) return [];
    if (!billActiveIn(bill, month)) return []; // instalment plan not running this month
    const tag = tags.find((t) => t.id === bill.tag_id);
    const date = dueDateIn(month, bill.due_day);
    if (!tag || date > todayStr) return [];
    // Plans: only what's still short by this month (nothing when paid ahead or off).
    const short = planShortfall(bill, transactions, month);
    if (short !== null) {
      if (short <= 0) return [];
    } else if (transactions.some((t) => t.tag_id === bill.tag_id && t.date.startsWith(month))) return [];
    return [
      {
        date,
        category_id: tag.category_id,
        tag_id: tag.id,
        amount: short ?? bill.expected_amount,
        description: AUTO_BILL_NOTE,
        is_one_off: false,
      },
    ];
  });
}

// ---- Where each monthly bill stands in a month (Overview's Monthly bills card) ----

export type BillStatus = "logged" | "overdue" | "due-soon" | "upcoming" | "missing" | "auto" | "auto-pending";

export interface BillRow {
  id: string;
  tag_id: string;
  category_id: string;
  tag_name: string;
  status: BillStatus;
  daysLeft: number | null;
  dueDate: string | null;
  amount: number | null; // what "Log missing bills" would enter; null when unknown
  date: string; // the date it would be logged on
}

// Each active bill in `month` (YYYY-MM), as of `today` (YYYY-MM-DD), sorted by name. Bills are
// matched by tag id, so renaming a tag doesn't break them. Instalment plans only count in their
// own months, so the forecast, budgets and this list include a plan's payment from its first
// month to its last, and not after.
export function billRowsFor(opts: {
  bills: RecurringBill[];
  tags: Tag[];
  transactions: Transaction[];
  month: string;
  today: string;
}): BillRow[] {
  const { bills, tags, transactions, month, today } = opts;
  const currentMonth = today.slice(0, 7);
  const daysInMonth = getDaysInMonth(parseISO(`${month}-01`));
  const loggedTagIds = new Set(transactions.filter((t) => t.date.startsWith(month)).map((t) => t.tag_id));
  const dayStr = (day: number) => `${month}-${String(Math.min(day, daysInMonth)).padStart(2, "0")}`;

  return bills
    .filter((b) => b.is_active && billActiveIn(b, month))
    .flatMap((bill) => {
      const tag = tags.find((t) => t.id === bill.tag_id);
      if (!tag) return [];
      // Plans count what's been paid by this month (paid ahead or off = done); other bills, a
      // payment logged this month.
      const short = planShortfall(bill, transactions, month);
      const isLogged = short !== null ? short <= 0 : loggedTagIds.has(tag.id);
      const dueDate = bill.due_day ? dayStr(bill.due_day) : null;
      const daysLeft = dueDate
        ? Math.round((new Date(dueDate + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000)
        : null;

      // Auto bills are added by the daily job (or on open in local-only mode), so they aren't "due".
      const isAuto = Boolean(bill.auto_log && canAutoLog(bill));

      let status: BillStatus = "missing";
      if (isLogged) status = "logged";
      else if (isAuto && month >= currentMonth)
        status = month > currentMonth || (daysLeft ?? 0) > 0 ? "auto" : "auto-pending";
      else if (month > currentMonth) status = "upcoming";
      else if (month === currentMonth) {
        if (daysLeft === null) status = "missing";
        else if (daysLeft < 0) status = "overdue";
        else if (daysLeft <= 3) status = "due-soon";
        else status = "upcoming";
      }

      // What "Log missing bills" would enter: expected amount, else the last payment.
      const last = transactions
        .filter((t) => t.tag_id === tag.id && t.date < `${month}-01`)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const amount = short ?? bill.expected_amount ?? last?.amount ?? null;
      const rawDate = dueDate ?? (last ? dayStr(Number(last.date.slice(8, 10))) : null) ?? today;
      return [
        {
          id: bill.id,
          tag_id: tag.id,
          category_id: tag.category_id,
          tag_name: tag.name,
          status,
          daysLeft,
          dueDate,
          amount,
          date: rawDate > today ? today : rawDate,
        },
      ];
    })
    .sort((a, b) => a.tag_name.localeCompare(b.tag_name));
}
