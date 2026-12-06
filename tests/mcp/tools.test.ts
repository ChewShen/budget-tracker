import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Dataset } from "../../mcp/data";
import { accountConfigFromEnv, loadDemo, loadEnvLocal } from "../../mcp/data";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tools from "../../mcp/tools";

// The MCP tools on the demo data, on a fixed day. The demo is made from today's date, so the
// clock is fixed before it's built; the same day as the browser tests, whose screens show the
// same numbers (RM 1,061.10 spent in December, on pace for RM 2,993.94, net worth RM 30,935).
const TODAY = "2026-12-06";
let demo: Dataset;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T10:00:00+08:00`));
  demo = await loadDemo();
});
afterAll(() => {
  vi.useRealTimers();
});

describe("month_summary", () => {
  it("gives the month's spending and forecast as Overview shows them", () => {
    const s = tools.monthSummary(demo, "2026-12", TODAY);
    expect(s.spent).toBe(1061.1);
    expect(s.forecast?.month_end).toBe(2993.94);
    expect(s.in_progress).toBe(true);
    expect(s.top_categories[0].amount).toBeGreaterThanOrEqual(s.top_categories[1].amount);
    expect(s.budgets.at_risk).toContain("Food");
  });

  it("has no forecast for a finished month", () => {
    const s = tools.monthSummary(demo, "2026-11", TODAY);
    expect(s.forecast).toBeNull();
    expect(s.in_progress).toBe(false);
    expect(s.spent).toBeGreaterThan(0);
  });
});

describe("list_expenses", () => {
  it("filters by tag and dates, any case, and counts every match even past the limit", () => {
    const all = demo.transactions.filter((t) => t.date >= "2026-11-01" && t.date <= "2026-11-30");
    const coffeeTag = demo.tags.find((t) => t.name === "Coffee")!.id;
    const coffee = all.filter((t) => t.tag_id === coffeeTag);
    const r = tools.listExpenses(demo, { tag: "coffee", from: "2026-11-01", to: "2026-11-30", limit: 2 });
    expect(r.count).toBe(coffee.length);
    expect(r.total).toBeCloseTo(coffee.reduce((s, t) => s + t.amount, 0), 2);
    expect(r.expenses).toHaveLength(2);
    expect(r.expenses.every((e) => e.tag === "Coffee" && e.date.startsWith("2026-11"))).toBe(true);
    expect(r.expenses[0].date >= r.expenses[1].date).toBe(true);
  });

  it("matches category names as the app shows them (Home Bills for Home_Bills)", () => {
    const r = tools.listExpenses(demo, { category: "home bills", limit: 500 });
    expect(r.count).toBeGreaterThan(0);
    expect(r.expenses.every((e) => e.category === "Home Bills")).toBe(true);
  });

  it("filters by amount", () => {
    const r = tools.listExpenses(demo, { min_amount: 100, limit: 500 });
    expect(r.expenses.every((e) => e.amount >= 100)).toBe(true);
  });
});

describe("compare_with_usual", () => {
  it("pro-rates the usual for a month in progress, biggest differences first", () => {
    const r = tools.compareWithUsual(demo, "2026-12", TODAY);
    expect(r.months_compared).toBe(2);
    const food = r.categories.find((c) => c.category === "Food")!;
    expect(food.usual_so_far).toBeCloseTo(food.usual_month * (6 / 31), 1);
    const gaps = r.categories.map((c) => Math.abs(c.difference));
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
  });
});

describe("bills_status", () => {
  it("shows each bill as the Monthly bills card does", () => {
    const r = tools.billsStatus(demo, "2026-12", TODAY);
    const bill = (name: string) => r.bills.find((b) => b.bill === name)!;
    expect(bill("Electric")).toMatchObject({ status: "upcoming", due: "2026-12-18" });
    expect(bill("iCloud").status).toBe("auto");
    expect(bill("Internet").status).toBe("logged");
    expect(r.instalment_plans.find((p) => p.plan === "MacBook Air instalment")?.finished).toBe(false);
  });
});

describe("savings_and_net_worth", () => {
  it("defaults to the latest month with balances, with the emergency fund as Savings shows it", () => {
    const r = tools.savingsAndNetWorth(demo, undefined, TODAY);
    expect(r.month).toBe("2026-11");
    expect(r.net_worth).toBe(30935);
    expect(r.emergency_fund.set_aside_for_goals).toBe(2250);
    expect(r.emergency_fund.months_covered).toBe(3.17);
    expect(r.net_worth_trend.map((m) => m.month)).toEqual(["2026-10", "2026-11"]);
  });

  it("says when a month has no balances yet", () => {
    const r = tools.savingsAndNetWorth(demo, "2026-12", TODAY);
    expect(r.recorded).toBe(false);
    expect(r.note).toMatch(/2026-10, 2026-11/);
  });
});

describe("goals and inbox", () => {
  it("lists active goals with progress, and bought ones apart", () => {
    const r = tools.goals(demo, TODAY);
    expect(r.goals.map((g) => g.goal)).toEqual(["iPhone 17 Pro", "Japan trip"]);
    expect(r.goals[0]).toMatchObject({ saved: 1650, ready: false });
    expect(r.bought.map((g) => g.goal)).toEqual(["MacBook Air"]);
  });

  it("lists what's waiting in the Inbox", () => {
    const r = tools.inbox(demo);
    expect(r.waiting).toBe(2);
    expect(r.total).toBe(21.4);
  });
});

describe("your account's settings", () => {
  it("names every missing setting", () => {
    expect(() => accountConfigFromEnv({})).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, BUDGET_MCP_EMAIL, BUDGET_MCP_PASSWORD/
    );
  });

  it("refuses the service-role key in place of the anon key, so RLS always applies", () => {
    const env = {
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "secret",
      SUPABASE_SERVICE_ROLE_KEY: "secret",
      BUDGET_MCP_EMAIL: "you@example.com",
      BUDGET_MCP_PASSWORD: "pw",
    };
    expect(() => accountConfigFromEnv(env)).toThrow(/service-role/);
    expect(accountConfigFromEnv({ ...env, SUPABASE_SERVICE_ROLE_KEY: "other" }).email).toBe("you@example.com");
  });

  it("reads settings from .env.local without overriding ones already set", () => {
    const file = join(mkdtempSync(join(tmpdir(), "mcp-env-")), ".env.local");
    writeFileSync(file, '# comment\r\nBUDGET_MCP_EMAIL="you@example.com"\nBUDGET_MCP_PASSWORD=from-file\n\nNOT A LINE\n');
    const env: Record<string, string | undefined> = { BUDGET_MCP_PASSWORD: "from-config" };
    loadEnvLocal(file, env);
    expect(env).toEqual({ BUDGET_MCP_EMAIL: "you@example.com", BUDGET_MCP_PASSWORD: "from-config" });
  });
});
