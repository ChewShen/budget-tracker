import { endOfMonth, format, parseISO } from "date-fns";
import { baseline, monthForecast, monthInsights, monthProgress, monthlyTotals, sumAmounts } from "../src/lib/analytics";
import { billRowsFor } from "../src/lib/bills";
import { budgetStatus } from "../src/lib/budgets";
import { calculateSalaryMetrics } from "../src/lib/formulas";
import { earmarkedTotal, goalProgress, netTarget } from "../src/lib/goals";
import { instalmentProgress, isInstalment, totalOwed } from "../src/lib/instalments";
import {
  averageMonthlySpend,
  buildSnapshots,
  liquidOf,
  netWorthOf,
  reachMonth,
  savingPace,
  snapshotFor,
} from "../src/lib/savings";
import type { Transaction } from "../src/lib/types";
import type { Dataset } from "./data";

// The tools' answers, as plain functions of the data and today's date, so they're tested
// without a server. Each reuses the logic the app's pages use, so the numbers match the app.
// Months are "YYYY-MM", dates "YYYY-MM-DD", amounts in RM.

const round2 = (n: number) => Math.round(n * 100) / 100;
const label = (name?: string) => (name || "Others").replace(/_/g, " "); // as categoryLabel in the app
const monthName = (month: string) => format(parseISO(`${month}-01`), "MMMM yyyy");

// Expenses with their category and tag names filled in (the demo data only has ids).
function named(data: Dataset): Transaction[] {
  const categories = new Map(data.categories.map((c) => [c.id, c.name]));
  const tags = new Map(data.tags.map((t) => [t.id, t.name]));
  return data.transactions.map((t) => ({
    ...t,
    category_name: t.category_name ?? categories.get(t.category_id),
    tag_name: t.tag_name ?? tags.get(t.tag_id),
  }));
}

const inMonth = (txs: Transaction[], month: string) => txs.filter((t) => t.date.startsWith(month));
const billTagIdsOf = (data: Dataset) => new Set(data.bills.map((b) => b.tag_id));

// Bills not logged yet with a known amount, as the app counts them for the forecast and budgets.
function billsToCome(data: Dataset, month: string, today: string) {
  return billRowsFor({ bills: data.bills, tags: data.tags, transactions: data.transactions, month, today }).filter(
    (r) => r.status !== "logged" && r.amount !== null
  );
}

// ---- budgets ----

export function budgets(data: Dataset, month: string, today: string) {
  const txs = inMonth(named(data), month);
  const upcoming = billsToCome(data, month, today);
  const currentMonth = today.slice(0, 7);
  const rows = data.budgets.flatMap((b) => {
    const category = data.categories.find((c) => c.id === b.category_id);
    if (!category) return [];
    const s = budgetStatus({
      limit: b.monthly_limit,
      categoryTxs: txs.filter((t) => t.category_id === b.category_id),
      month,
      today,
      billTagIds: billTagIdsOf(data),
      upcomingBills:
        month >= currentMonth
          ? upcoming.filter((r) => r.category_id === b.category_id).reduce((sum, r) => sum + (r.amount as number), 0)
          : 0,
    });
    return [
      {
        category: label(category.name),
        limit: s.limit,
        spent: s.spent,
        projected: s.projected,
        remaining: s.remaining,
        per_day_left: s.perDayLeft,
        state: s.state, // ok | at-risk | over
      },
    ];
  });
  return { month, budgets: rows.sort((a, b) => b.spent / b.limit - a.spent / a.limit) };
}

// ---- month_summary ----

export function monthSummary(data: Dataset, month: string, today: string) {
  const txs = named(data);
  const monthTxs = inMonth(txs, month);
  const total = sumAmounts(monthTxs);
  const previous = monthlyTotals(txs, month, 2).find((m) => m.month < month)?.total ?? null;
  const forecast = monthForecast(
    monthTxs,
    month,
    today,
    billTagIdsOf(data),
    billsToCome(data, month, today).reduce((sum, r) => sum + (r.amount as number), 0)
  );
  const byCategory = new Map<string, number>();
  monthTxs.forEach((t) => byCategory.set(label(t.category_name), (byCategory.get(label(t.category_name)) || 0) + t.amount));
  const salary = calculateSalaryMetrics(data.profile.default_gross_salary, total, data.profile);
  const budgetRows = budgets(data, month, today).budgets;

  return {
    month,
    month_name: monthName(month),
    in_progress: today.slice(0, 7) === month,
    spent: total,
    expenses: monthTxs.length,
    previous_month_spent: previous,
    forecast: forecast && {
      month_end: forecast.projected,
      everyday_per_day: forecast.flexibleDaily,
      days_left: forecast.daysLeft,
      bills_to_come: forecast.billsToCome,
    },
    take_home: salary.netSalary,
    left_after_spending: salary.netCashSaved,
    savings_rate_percent: salary.savingsRate,
    top_categories: [...byCategory.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([category, amount]) => ({ category, amount: round2(amount) })),
    budgets: {
      over: budgetRows.filter((b) => b.state === "over").map((b) => b.category),
      at_risk: budgetRows.filter((b) => b.state === "at-risk").map((b) => b.category),
      ok: budgetRows.filter((b) => b.state === "ok").length,
    },
    highlights: monthInsights(txs, month, today, 3).map((i) => (i.detail ? `${i.title} ${i.detail}` : i.title)),
  };
}

// ---- list_expenses ----

export interface ExpenseFilter {
  from?: string;
  to?: string;
  category?: string;
  tag?: string;
  search?: string;
  min_amount?: number;
  max_amount?: number;
  limit?: number;
}

export function listExpenses(data: Dataset, f: ExpenseFilter) {
  const has = (value: string | undefined, part: string) => (value ?? "").toLowerCase().includes(part.toLowerCase());
  const matches = named(data)
    .filter(
      (t) =>
        (!f.from || t.date >= f.from) &&
        (!f.to || t.date <= f.to) &&
        (!f.category || has(label(t.category_name), f.category.replace(/_/g, " "))) &&
        (!f.tag || has(t.tag_name, f.tag)) &&
        (!f.search || has(t.description, f.search) || has(t.tag_name, f.search)) &&
        (f.min_amount === undefined || t.amount >= f.min_amount) &&
        (f.max_amount === undefined || t.amount <= f.max_amount)
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
  const limit = Math.min(Math.max(f.limit ?? 50, 1), 500);
  return {
    count: matches.length,
    total: sumAmounts(matches),
    shown: Math.min(limit, matches.length),
    expenses: matches.slice(0, limit).map((t) => ({
      date: t.date,
      amount: t.amount,
      category: label(t.category_name),
      tag: t.tag_name ?? null,
      description: t.description || null,
      one_off: t.is_one_off,
    })),
  };
}

// ---- compare_with_usual ----

export function compareWithUsual(data: Dataset, month: string, today: string) {
  const txs = named(data);
  const monthTxs = inMonth(txs, month);
  const usual = baseline(txs, month, (t) => label(t.category_name));
  const progress = monthProgress(month, today);
  const now = new Map<string, number>();
  monthTxs.forEach((t) => now.set(label(t.category_name), (now.get(label(t.category_name)) || 0) + t.amount));
  const names = new Set([...now.keys(), ...usual.average.keys()]);
  const rows = [...names].map((category) => {
    const spent = round2(now.get(category) || 0);
    const average = usual.average.get(category) || 0;
    const expected = round2(average * progress); // the usual, pro-rated for a month in progress
    return {
      category,
      spent,
      usual_so_far: expected,
      usual_month: average,
      difference: round2(spent - expected),
    };
  });
  return {
    month,
    months_compared: usual.monthsUsed,
    note:
      progress < 1
        ? `Month in progress (${Math.round(progress * 100)}% through): the usual is pro-rated to date.`
        : "Full month against the average of up to 3 earlier months with expenses.",
    categories: rows.sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference)),
    highlights: monthInsights(txs, month, today, 5).map((i) => ({ tone: i.tone, text: i.detail ? `${i.title} ${i.detail}` : i.title })),
  };
}

// ---- bills_status ----

export function billsStatus(data: Dataset, month: string, today: string) {
  const rows = billRowsFor({ bills: data.bills, tags: data.tags, transactions: data.transactions, month, today });
  const plans = data.bills.flatMap((bill) => {
    if (!isInstalment(bill)) return [];
    const p = instalmentProgress(bill, data.transactions, today);
    const tag = data.tags.find((t) => t.id === bill.tag_id);
    if (!p || !tag) return [];
    return [
      {
        plan: tag.name,
        monthly: p.monthly,
        payments_made: p.paid,
        payments_total: p.total,
        paid: round2(p.paidAmount),
        still_owed: p.owed,
        from: p.firstMonth,
        to: p.lastMonth,
        finished: p.finished,
      },
    ];
  });
  return {
    month,
    bills: rows.map((r) => ({
      bill: r.tag_name,
      status: r.status, // logged | overdue | due-soon | upcoming | missing | auto | auto-pending
      due: r.dueDate,
      days_left: r.daysLeft,
      amount: r.amount,
    })),
    not_logged: rows.filter((r) => !["logged", "auto", "auto-pending"].includes(r.status)).length,
    instalment_plans: plans,
  };
}

// ---- savings_and_net_worth ----

// `month` defaults to the latest month with balances recorded (this month's usually aren't yet).
export function savingsAndNetWorth(data: Dataset, requested: string | undefined, today: string) {
  const snapshots = buildSnapshots(data.savingsBalances);
  const month = requested ?? snapshots.at(-1)?.month.slice(0, 7) ?? today.slice(0, 7);
  const current = snapshotFor(snapshots, month);
  const currentMonth = today.slice(0, 7);
  const monthEnd = format(endOfMonth(parseISO(`${month}-01`)), "yyyy-MM-dd");
  // As on the Savings page: a plan counts from the goal's bought date, else its first payment month.
  const owed = totalOwed(
    data.bills,
    data.transactions,
    monthEnd < today ? monthEnd : today,
    (b) => data.goals.find((g) => g.id === b.goal_id)?.bought_at
  );
  const spend = averageMonthlySpend(data.transactions, month, currentMonth);
  const takeHome = calculateSalaryMetrics(data.profile.default_gross_salary, 0, data.profile).netSalary;
  const pace = savingPace(snapshots, data.savingsAccounts, month, takeHome, spend.average);
  const isLatest = Boolean(current) && snapshots.at(-1)?.month === current?.month;
  const earmarked = isLatest ? earmarkedTotal(data.goals, data.goalContributions) : 0;
  const liquid = current ? liquidOf(current, data.savingsAccounts) : 0;
  const freeLiquid = Math.max(0, liquid - earmarked);
  const target = round2(data.emergencyMonths * spend.average);

  return {
    month,
    recorded: Boolean(current),
    note: current ? undefined : `No balances recorded for ${monthName(month)}. Months with balances: ${snapshots.map((s) => s.month.slice(0, 7)).join(", ") || "none"}.`,
    accounts: current
      ? data.savingsAccounts
          .filter((a) => current.balances[a.id])
          .map((a) => ({
            account: a.name,
            kind: a.kind, // liquid counts toward the emergency fund; locked (e.g. EPF) only toward net worth
            balance: current.balances[a.id].balance,
            interest_rate_percent: round2(current.balances[a.id].rate * 100),
          }))
      : [],
    net_worth: current ? netWorthOf(current) : null,
    liquid,
    owed_on_instalments: owed,
    net_worth_after_debts: current ? round2(netWorthOf(current) - owed) : null,
    emergency_fund: {
      target_months: data.emergencyMonths,
      average_monthly_spend: spend.average,
      target,
      set_aside_for_goals: round2(earmarked),
      available: round2(freeLiquid),
      months_covered: spend.average > 0 ? round2(freeLiquid / spend.average) : null,
      saving_per_month: pace.perMonth,
      saving_measured_from: pace.basis, // balances (recorded months) or budget (salary minus spending)
      reached_by: current ? reachMonth(month, target - freeLiquid, pace.perMonth) : null,
    },
    net_worth_trend: snapshots.slice(-12).map((s) => ({ month: s.month.slice(0, 7), net_worth: netWorthOf(s) })),
  };
}

// ---- goals ----

export function goals(data: Dataset, today: string) {
  const day = parseISO(today);
  const active = data.goals.filter((g) => g.status === "active");
  return {
    goals: active.map((g) => {
      const p = goalProgress(g, data.goalContributions, day);
      return {
        goal: g.name,
        price: g.target_amount,
        after_trade_in_and_discounts: netTarget(g, day),
        saved: p.saved,
        remaining: p.remaining,
        percent: Math.round(p.ratio * 100),
        ready: p.isReady,
        target_date: g.target_date ?? null,
        needed_per_month: p.neededPerMonth,
        saving_per_month: p.pacePerMonth,
        ready_by: p.readyBy,
      };
    }),
    bought: data.goals.filter((g) => g.status === "bought").map((g) => ({ goal: g.name, bought_on: g.bought_at ?? null })),
    set_aside_total: round2(earmarkedTotal(data.goals, data.goalContributions)),
  };
}

// ---- inbox ----

export function inbox(data: Dataset) {
  return {
    waiting: data.inbox.length,
    total: round2(data.inbox.reduce((sum, i) => sum + (i.amount ?? 0), 0)),
    items: data.inbox.map((i) => ({
      amount: i.amount,
      merchant: i.merchant,
      date: i.occurred_on,
      from: i.source,
      suggested: [i.suggested_category && label(i.suggested_category), i.suggested_tag].filter(Boolean).join(" / ") || null,
    })),
    note: "Payments captured by the Shortcut or a statement import, waiting to be confirmed in the app. This tool can't confirm or change them.",
  };
}
