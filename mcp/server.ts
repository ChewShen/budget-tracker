#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { accountConfigFromEnv, loadAccount, loadDemo, loadEnvLocal, type Dataset } from "./data";
import * as tools from "./tools";

// A local, read-only MCP server for the budget tracker: lets Claude (Desktop or Code) answer
// questions about spending, bills, budgets, savings, goals and the Inbox. Runs on the demo data
// unless BUDGET_MCP_DATA=account. Talks over stdio only; no port is opened. See docs/mcp.md.

const MODE = process.env.BUDGET_MCP_DATA === "account" ? "account" : "demo";
if (MODE === "account") loadEnvLocal(); // only your account needs settings; the demo reads nothing
const CACHE_MS = 60_000; // reload at most once a minute, so new expenses show up

// Today in Malaysia, the app's time zone.
const todayInMalaysia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date());

let cache: { at: number; data: Dataset } | null = null;
async function data(): Promise<Dataset> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.data;
  const loaded = MODE === "account" ? await loadAccount(accountConfigFromEnv()) : await loadDemo();
  cache = { at: Date.now(), data: loaded };
  return loaded;
}

const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "YYYY-MM")
  .optional()
  .describe("Month as YYYY-MM. Defaults to this month.");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

// Every tool only reads; the hints tell the client so.
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

const answer = (value: unknown, source: Dataset["source"]) => ({
  content: [{ type: "text" as const, text: JSON.stringify({ data_source: source, currency: "MYR (RM)", ...(value as object) }, null, 2) }],
});

async function run(fn: (d: Dataset, today: string) => unknown) {
  try {
    const d = await data();
    return answer(fn(d, todayInMalaysia()), d.source);
  } catch (e) {
    return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
  }
}

const server = new McpServer(
  { name: "budget-tracker", version: "0.1.0" },
  {
    instructions:
      `Read-only access to a personal budget tracker (Malaysia, amounts in RM), on ${MODE === "demo" ? "made-up demo data" : "the signed-in user's own data"}. ` +
      "Use month_summary for an overview, list_expenses for specific questions (shop, tag, dates), compare_with_usual for what's unusual, " +
      "bills_status, budgets, savings_and_net_worth, goals and inbox for those areas. Nothing can be changed through these tools.",
  }
);

server.registerTool(
  "month_summary",
  {
    title: "Month summary",
    description:
      "A month at a glance: spent so far, month-end forecast (current month), take-home pay left after spending, top categories, budgets over or at risk, and the notable highlights.",
    inputSchema: { month },
    annotations: READ_ONLY,
  },
  ({ month: m }) => run((d, today) => tools.monthSummary(d, m ?? today.slice(0, 7), today))
);

server.registerTool(
  "list_expenses",
  {
    title: "List expenses",
    description:
      "Expenses matching filters, newest first, with their count and total. E.g. 'coffee in November': tag 'Coffee', from 2026-11-01 to 2026-11-30. Text filters match part of the name, any case.",
    inputSchema: {
      from: date.optional().describe("First date, YYYY-MM-DD"),
      to: date.optional().describe("Last date, YYYY-MM-DD"),
      category: z.string().max(60).optional().describe("Category name, or part of it (e.g. 'Food', 'Transport')"),
      tag: z.string().max(60).optional().describe("Tag name, or part of it (e.g. 'Lunch', 'Grab')"),
      search: z.string().max(60).optional().describe("Text in the description or tag (e.g. a shop name)"),
      min_amount: z.number().nonnegative().optional(),
      max_amount: z.number().nonnegative().optional(),
      limit: z.number().int().min(1).max(500).optional().describe("Most rows to list (default 50); count and total cover every match"),
    },
    annotations: READ_ONLY,
  },
  (filter) => run((d) => tools.listExpenses(d, filter))
);

server.registerTool(
  "compare_with_usual",
  {
    title: "Compare with usual",
    description:
      "Each category this month against its average of up to 3 earlier months (pro-rated for a month in progress), biggest differences first, plus the app's highlights.",
    inputSchema: { month },
    annotations: READ_ONLY,
  },
  ({ month: m }) => run((d, today) => tools.compareWithUsual(d, m ?? today.slice(0, 7), today))
);

server.registerTool(
  "bills_status",
  {
    title: "Monthly bills",
    description:
      "Each monthly bill's status for a month (logged, overdue, due soon, upcoming, missing, or added automatically), its due date and amount, and every instalment plan's progress.",
    inputSchema: { month },
    annotations: READ_ONLY,
  },
  ({ month: m }) => run((d, today) => tools.billsStatus(d, m ?? today.slice(0, 7), today))
);

server.registerTool(
  "budgets",
  {
    title: "Budgets",
    description:
      "Each category's monthly limit against what's spent, the projected month-end (bills still to come included) and the state: ok, at-risk or over.",
    inputSchema: { month },
    annotations: READ_ONLY,
  },
  ({ month: m }) => run((d, today) => tools.budgets(d, m ?? today.slice(0, 7), today))
);

server.registerTool(
  "savings_and_net_worth",
  {
    title: "Savings and net worth",
    description:
      "Balances per account at a month's end, net worth (and after what's owed on instalment plans), the emergency fund (months covered, target, when it's reached) and the net worth trend.",
    inputSchema: { month: month.describe("Month as YYYY-MM. Defaults to the latest month with balances recorded.") },
    annotations: READ_ONLY,
  },
  ({ month: m }) => run((d, today) => tools.savingsAndNetWorth(d, m, today))
);

server.registerTool(
  "goals",
  {
    title: "Goals",
    description:
      "Active savings goals: price after trade-in and discounts, saved so far, what's left, the monthly amount needed for a target date, and when it's ready at the current pace.",
    annotations: READ_ONLY,
  },
  () => run((d, today) => tools.goals(d, today))
);

server.registerTool(
  "inbox",
  {
    title: "Inbox",
    description: "Payments waiting in the Inbox to be confirmed (from the Shortcut or a statement import). Read only.",
    annotations: READ_ONLY,
  },
  () => run((d) => tools.inbox(d))
);

server
  .connect(new StdioServerTransport())
  // stdout carries the protocol, so anything for people goes to stderr.
  .then(() => console.error(`budget-tracker MCP server running on ${MODE} data (read-only)`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
