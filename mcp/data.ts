import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { fetchAllTransactions } from "../src/lib/supabase/fetch-all";
import type {
  Budget,
  Category,
  Goal,
  GoalContribution,
  RecurringBill,
  SavingsAccount,
  SavingsBalance,
  Tag,
  Transaction,
  UserSalaryProfile,
} from "../src/lib/types";

// Everything the tools read, from the demo data or from your account. Read only: nothing here
// writes, and with your account every query runs as you, so row-level security applies.

export interface InboxEntry {
  id: string;
  amount: number | null;
  merchant: string | null;
  occurred_on: string | null; // YYYY-MM-DD
  source: string;
  suggested_category: string | null;
  suggested_tag: string | null;
  created_at: string;
}

export interface Dataset {
  source: "demo" | "account";
  categories: Category[];
  tags: Tag[];
  transactions: Transaction[];
  bills: RecurringBill[];
  budgets: Budget[];
  goals: Goal[];
  goalContributions: GoalContribution[];
  savingsAccounts: SavingsAccount[];
  savingsBalances: SavingsBalance[];
  profile: UserSalaryProfile;
  emergencyMonths: number;
  inbox: InboxEntry[];
}

// Same defaults as the app (DEFAULT_PROFILE in src/lib/budget-context.tsx and the user_profiles columns).
const DEFAULT_PROFILE: UserSalaryProfile = { default_gross_salary: 3500, epf_rate: 0.11, socso_rate: 17.25, eis_rate: 6.9 };
const DEFAULT_EMERGENCY_MONTHS = 6;

// ---- Demo: the same made-up data as the app's "Try the demo", built from today's date ----

export async function loadDemo(): Promise<Dataset> {
  const demo = await import("../src/lib/mock-data");
  const tagName = (id: string) => demo.INITIAL_TAGS.find((t) => t.id === id)?.name ?? null;
  const tagCategory = (id: string) => {
    const tag = demo.INITIAL_TAGS.find((t) => t.id === id);
    return demo.INITIAL_CATEGORIES.find((c) => c.id === tag?.category_id)?.name ?? null;
  };
  const lunch = demo.INITIAL_TAGS.find((t) => t.name === "Lunch")?.id ?? "";
  const coffee = demo.INITIAL_TAGS.find((t) => t.name === "Coffee")?.id ?? "";
  const today = new Date().toISOString().slice(0, 10);
  // The app's demo has no Inbox (it needs an account), so two made-up payments stand in.
  const inbox: InboxEntry[] = [
    { id: "inbox-1", amount: 14.9, merchant: "Kedai Makan Contoh", occurred_on: today, source: "shortcut", suggested_category: tagCategory(lunch), suggested_tag: tagName(lunch), created_at: `${today}T12:41:00+08:00` },
    { id: "inbox-2", amount: 6.5, merchant: "Kopi Contoh", occurred_on: today, source: "shortcut", suggested_category: tagCategory(coffee), suggested_tag: tagName(coffee), created_at: `${today}T15:12:00+08:00` },
  ];
  return {
    source: "demo",
    categories: demo.INITIAL_CATEGORIES,
    tags: demo.INITIAL_TAGS,
    transactions: demo.INITIAL_TRANSACTIONS,
    bills: demo.INITIAL_BILLS,
    budgets: demo.INITIAL_BUDGETS,
    goals: demo.INITIAL_GOALS,
    goalContributions: demo.INITIAL_GOAL_CONTRIBUTIONS,
    savingsAccounts: demo.INITIAL_SAVINGS_ACCOUNTS,
    savingsBalances: demo.INITIAL_SAVINGS_BALANCES,
    profile: DEFAULT_PROFILE,
    emergencyMonths: DEFAULT_EMERGENCY_MONTHS,
    inbox,
  };
}

// ---- Your account: signed in as you with the public (anon) key, so RLS limits every read ----

type Env = Record<string, string | undefined>;

export interface AccountConfig {
  url: string;
  anonKey: string;
  email: string;
  password: string;
}

// Fills in settings from the project's .env.local (gitignored), so the sign-in details stay out
// of Claude's config file. Values already set (e.g. in that config) win.
export function loadEnvLocal(file = join(__dirname, "..", ".env.local"), env: Env = process.env) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || env[m[1]] !== undefined) continue;
    env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}

export function accountConfigFromEnv(env: Env = process.env): AccountConfig {
  const config = {
    url: env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    email: env.BUDGET_MCP_EMAIL ?? "",
    password: env.BUDGET_MCP_PASSWORD ?? "",
  };
  const missing = Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: config.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: config.anonKey,
    BUDGET_MCP_EMAIL: config.email,
    BUDGET_MCP_PASSWORD: config.password,
  })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) throw new Error(`BUDGET_MCP_DATA=account needs ${missing.join(", ")}. See docs/mcp.md.`);
  if (env.SUPABASE_SERVICE_ROLE_KEY && env.SUPABASE_SERVICE_ROLE_KEY === config.anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is the service-role key. Use the anon key, so RLS applies.");
  }
  return config;
}

export async function loadAccount(config: AccountConfig): Promise<Dataset> {
  const supabase = createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: config.email, password: config.password });
  if (signInError) throw new Error(`Couldn't sign in: ${signInError.message}`);

  try {
    const [cats, tgs, txs, bls, bgs, gls, gcs, sva, svb, prof, inb] = await Promise.all([
      supabase.from("categories").select("*").order("name"),
      supabase.from("tags").select("*").order("name"),
      fetchAllTransactions(supabase),
      supabase.from("recurring_sentinel").select("*"),
      supabase.from("budgets").select("id, category_id, monthly_limit"),
      supabase.from("goals").select("*").order("priority"),
      supabase.from("goal_contributions").select("*").order("date"),
      supabase.from("savings_accounts").select("id, name, kind, position, archived").order("position"),
      supabase.from("savings_balances").select("id, account_id, month, balance, rate").order("month"),
      supabase.from("user_profiles").select("*").maybeSingle(),
      supabase
        .from("inbox_items")
        .select("id, amount, merchant, occurred_on, source, created_at, categories(name), tags(name)")
        .eq("status", "pending")
        .order("created_at"),
    ]);
    const failed = [cats, tgs, txs, bls, bgs, gls, gcs, sva, svb].find((r) => r.error);
    if (failed?.error) throw new Error(`Couldn't load your data: ${failed.error.message}`);

    const num = (v: unknown) => Number(v ?? 0);
    const profile = prof.data ?? {};
    return {
      source: "account",
      categories: cats.data ?? [],
      tags: tgs.data ?? [],
      transactions: (txs.data ?? []).map((d: any) => ({
        id: d.id,
        date: d.date,
        category_id: d.category_id,
        category_name: d.categories?.name,
        tag_id: d.tag_id,
        tag_name: d.tags?.name,
        amount: num(d.amount),
        description: d.description ?? undefined,
        is_one_off: Boolean(d.is_one_off),
      })),
      bills: (bls.data ?? []).map((b: any) => ({
        ...b,
        expected_amount: b.expected_amount == null ? null : num(b.expected_amount),
        cash_price: b.cash_price == null ? null : num(b.cash_price),
        down_payment: b.down_payment == null ? null : num(b.down_payment),
      })),
      budgets: (bgs.data ?? []).map((b: any) => ({ ...b, monthly_limit: num(b.monthly_limit) })),
      goals: (gls.data ?? []).map((g: any) => ({
        ...g,
        target_amount: num(g.target_amount),
        trade_in_value: num(g.trade_in_value),
        discounts: Array.isArray(g.discounts) ? g.discounts : [],
      })),
      goalContributions: (gcs.data ?? []).map((c: any) => ({ ...c, amount: num(c.amount) })),
      savingsAccounts: (sva.data ?? []).map((a: any) => ({ ...a, archived: Boolean(a.archived) })),
      savingsBalances: (svb.data ?? []).map((b: any) => ({ ...b, balance: num(b.balance), rate: num(b.rate) })),
      profile: {
        default_gross_salary: num(profile.default_gross_salary ?? DEFAULT_PROFILE.default_gross_salary),
        epf_rate: num(profile.epf_rate ?? DEFAULT_PROFILE.epf_rate),
        socso_rate: num(profile.socso_rate ?? DEFAULT_PROFILE.socso_rate),
        eis_rate: num(profile.eis_rate ?? DEFAULT_PROFILE.eis_rate),
      },
      emergencyMonths: num(profile.emergency_months ?? DEFAULT_EMERGENCY_MONTHS),
      // The Inbox is optional (before its migration the table doesn't exist): empty then.
      inbox: inb.error
        ? []
        : (inb.data ?? []).map((i: any) => ({
            id: i.id,
            amount: i.amount == null ? null : num(i.amount),
            merchant: i.merchant,
            occurred_on: i.occurred_on,
            source: i.source,
            suggested_category: i.categories?.name ?? null,
            suggested_tag: i.tags?.name ?? null,
            created_at: i.created_at,
          })),
    };
  } finally {
    await supabase.auth.signOut({ scope: "local" }); // only this session, not your phone's
  }
}
