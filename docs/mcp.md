# Ask Claude about your budget (MCP server)

A small [MCP](https://modelcontextprotocol.io) server that lets Claude (Claude Desktop or Claude Code) answer questions about the budget: "How much did I spend on coffee in November?", "Which bills haven't I logged?", "Am I on track for the iPhone?", "How many months would my emergency fund last?".

- **Read only.** Eight tools that answer questions. Nothing can be added, changed or deleted through them.
- **Demo data by default.** It runs on the same made-up data as the app's "Try the demo", so anyone can try it with no account. Your own data is an explicit switch.
- **Local.** It runs on your computer and talks to Claude over stdio. No port is opened and nothing is deployed.
- **Same numbers as the app.** The tools call the logic in `src/lib/` that the app's pages use (forecast, budgets, bills, insights, savings, goals, instalments). The tests check the answers against what the demo's screens show.

For what you can ask and how to read the answers, see the [User Guide → Ask Claude about your budget](user-guide.md#12-ask-claude-about-your-budget-optional). This page is the setup and the technical side.

## Tools

| Tool | Answers | Built on |
|---|---|---|
| `month_summary` | Spent so far, month-end forecast, take-home left, top categories, budgets over or at risk, highlights | `monthForecast`, `budgetStatus`, `monthInsights`, `calculateSalaryMetrics` |
| `list_expenses` | Expenses by dates, category, tag, text or amount, with count and total | Expenses with their category and tag names |
| `compare_with_usual` | Each category against its 3-month average (pro-rated mid-month), plus highlights | `baseline`, `monthProgress`, `monthInsights` |
| `bills_status` | Each bill's status (logged, overdue, due soon, upcoming, auto) and every instalment plan's progress | `billRowsFor`, `instalmentProgress` |
| `budgets` | Each category's limit, spent, projected month-end and state | `budgetStatus` |
| `savings_and_net_worth` | Balances, net worth (and after instalments owed), emergency fund, net worth trend | `buildSnapshots`, `savingPace`, `reachMonth`, `totalOwed` |
| `goals` | Each goal's net price, saved, remaining, needed per month, ready by | `goalProgress`, `netTarget` |
| `inbox` | Payments waiting to be confirmed | `inbox_items` (pending) |

Months are `YYYY-MM` and default to this month (savings default to the latest month with balances). Amounts are in RM. Every answer says whether it came from the demo or your account.

## Set up

Needs the project installed (`npm install`).

### Claude Code

The repo's `.mcp.json` registers the server on the demo data, so opening the project in Claude Code offers to turn it on. Or add it yourself:

```bash
claude mcp add budget-tracker -- node node_modules/tsx/dist/cli.mjs mcp/server.ts
```

### Claude Desktop

Settings → Developer → Edit Config, and add (with your own path to the project):

```json
{
  "mcpServers": {
    "budget-tracker": {
      "command": "node",
      "args": ["C:/budget-tracker/node_modules/tsx/dist/cli.mjs", "C:/budget-tracker/mcp/server.ts"]
    }
  }
}
```

Restart Claude Desktop. The tools show up under the tools menu.

To try it without Claude: `npm run mcp` starts the server (it waits for a client on stdin), and `npx @modelcontextprotocol/inspector npm run mcp` opens a test page for calling the tools.

## Your own data

1. Add to `.env.local` (gitignored; the Supabase URL and anon key are already there):
   ```bash
   BUDGET_MCP_EMAIL=you@example.com
   BUDGET_MCP_PASSWORD=your-app-password
   ```
2. Set `BUDGET_MCP_DATA` to `account` in the server's config:
   - Claude Desktop: add `"env": { "BUDGET_MCP_DATA": "account" }` next to `args`.
   - Claude Code: `claude mcp add budget-tracker --env BUDGET_MCP_DATA=account -- node node_modules/tsx/dist/cli.mjs mcp/server.ts`

It signs in as you with the public (anon) key, so row-level security applies to every read exactly as in the app. It refuses to start if the "anon" key is the service-role key. The data is loaded at most once a minute.

**What leaves your computer:** the answers to the questions you ask go to the model you're using (Anthropic, for Claude), like anything else you paste into a chat. The app itself still sends nothing to third parties. Keep it on the demo if that isn't what you want. See `docs/decisions.md` for why it's built this way.

## Files

- `mcp/server.ts`: the server and the tool definitions (names, descriptions, inputs, read-only hints).
- `mcp/tools.ts`: each tool's answer as a plain function of the data and today's date.
- `mcp/data.ts`: loads the demo data or your account's.
- `tests/mcp/`: the tools on the demo data, and the server started over stdio as Claude starts it.
