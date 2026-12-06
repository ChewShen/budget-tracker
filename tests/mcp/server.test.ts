import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

// The server as Claude starts it: over stdio, on the demo data. Every tool is listed as
// read-only and answers; bad input is refused.
describe("MCP server", () => {
  it("serves eight read-only tools that all answer on the demo data", async () => {
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["node_modules/tsx/dist/cli.mjs", "mcp/server.ts"],
        env: { ...(process.env as Record<string, string>), BUDGET_MCP_DATA: "demo" },
        stderr: "ignore",
      })
    );
    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(
        ["bills_status", "budgets", "compare_with_usual", "goals", "inbox", "list_expenses", "month_summary", "savings_and_net_worth"]
      );
      for (const t of tools) expect(t.annotations, t.name).toMatchObject({ readOnlyHint: true, destructiveHint: false });

      for (const t of tools) {
        const res = (await client.callTool({ name: t.name, arguments: {} })) as { isError?: boolean; content: { text: string }[] };
        expect(res.isError, t.name).toBeFalsy();
        expect(JSON.parse(res.content[0].text).data_source, t.name).toBe("demo");
      }

      const bad = (await client.callTool({ name: "month_summary", arguments: { month: "2026-13" } })) as { isError?: boolean };
      expect(bad.isError).toBe(true);
    } finally {
      await client.close();
    }
  }, 30_000);
});
