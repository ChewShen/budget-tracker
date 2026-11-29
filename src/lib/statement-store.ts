import { addDays, format, parseISO } from "date-fns";
import { createClient } from "./supabase/client";
import type { Logged, StatementLine } from "./reconcile";
import { inboxRow, isSettled, statementLineRow, type PlannedLine, type RememberedLine } from "./statement-import";

// Loading what a statement is matched against, and saving an import (cloud accounts only).

export const STATEMENT_MIGRATION_HINT = "Run scripts/migrations/2026-11-29_statement_import.sql in Supabase first.";
const MISSING = ["42P01", "PGRST205", "42703", "PGRST204"]; // a table or column the migration adds

const shift = (date: string, days: number) => format(addDays(parseISO(date), days), "yyyy-MM-dd");

export interface MatchData {
  logged: Logged[];
  seen: Set<string>; // fingerprints of lines imported before and still settled
  removed: Set<string>; // imported before, but the Inbox item was dismissed or the expense deleted since
  skipped: Set<string>; // imported before and set aside (skipped, or not spending)
  needsMigration: boolean;
}

// Expenses around the statement's dates (a card can post a few days after you paid), Inbox items
// waiting to be confirmed, and the lines imported before.
export async function loadMatchData(lines: StatementLine[], lateDays = 3): Promise<MatchData> {
  const db = createClient();
  const dates = lines.map((l) => l.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  let needsMigration = false;

  type Row = Record<string, unknown>;
  // Tries with the columns the migration adds, then without them.
  const select = async (run: (columns: string) => PromiseLike<{ data: unknown; error: { code: string; message: string } | null }>, full: string, base: string) => {
    let res = await run(full);
    if (res.error && MISSING.includes(res.error.code)) {
      needsMigration = true;
      res = await run(base);
    }
    return { rows: (res.data ?? []) as Row[], error: res.error };
  };

  const tx = await select(
    (cols) => db.from("transactions").select(cols).gte("date", shift(first, -lateDays)).lte("date", shift(last, 1)),
    "id, date, amount, description, reference, account",
    "id, date, amount, description"
  );
  if (tx.error) throw new Error(tx.error.message);
  const inbox = await select(
    (cols) => db.from("inbox_items").select(cols).eq("status", "pending"),
    "id, amount, merchant, occurred_on, created_at, reference, account",
    "id, amount, merchant, occurred_on, created_at"
  );
  const inboxRows = inbox.error ? [] : inbox.rows; // no Inbox table at all: nothing waiting

  const seen = new Set<string>();
  const removed = new Set<string>();
  const skipped = new Set<string>();
  const before = await db
    .from("statement_lines")
    .select("fingerprint, status, transaction_id, inbox_item_id, inbox_items(status)")
    .gte("posted_on", first)
    .lte("posted_on", last);
  if (before.error) {
    if (!MISSING.includes(before.error.code)) throw new Error(before.error.message);
    needsMigration = true;
  } else
    for (const r of (before.data ?? []) as unknown as (Omit<RememberedLine, "inbox_status"> & { fingerprint: string; inbox_items: { status: string } | null })[])
    {
      (isSettled({ ...r, inbox_status: r.inbox_items?.status ?? null }) ? seen : removed).add(r.fingerprint);
      if (r.status === "set_aside") skipped.add(r.fingerprint);
    }

  const text = (v: unknown) => (typeof v === "string" && v ? v : null);
  const logged: Logged[] = [
    ...tx.rows.map(
      (t): Logged => ({
        id: String(t.id),
        kind: "expense",
        date: String(t.date),
        amount: Number(t.amount),
        description: text(t.description) ?? undefined,
        reference: text(t.reference),
        account: text(t.account),
      })
    ),
    ...inboxRows.map(
      (i): Logged => ({
        id: String(i.id),
        kind: "inbox",
        date: text(i.occurred_on) ?? format(parseISO(String(i.created_at)), "yyyy-MM-dd"),
        amount: i.amount == null ? null : Number(i.amount),
        description: text(i.merchant) ?? undefined,
        reference: text(i.reference),
        account: text(i.account),
      })
    ),
  ];
  return { logged, seen, removed, skipped, needsMigration };
}

// Sends the chosen lines to the Inbox, then remembers every line so importing again adds nothing
// (replacing what was remembered for a line that was removed since).
// If remembering fails, the Inbox items are already there, and they match these lines next time.
export async function saveImport(plan: PlannedLine[]): Promise<{ sent: number; error: string | null }> {
  const db = createClient();
  const toSend = plan.filter((p) => p.status === "inbox").map((p) => ({ ...p, inboxItemId: crypto.randomUUID() }));
  if (toSend.length) {
    const { error } = await db.from("inbox_items").insert(toSend.map((p) => ({ id: p.inboxItemId, ...inboxRow(p.line) })));
    if (error) return { sent: 0, error: MISSING.includes(error.code) ? STATEMENT_MIGRATION_HINT : error.message };
  }
  const sentIds = new Map(toSend.map((p) => [p.fingerprint, p.inboxItemId]));
  const rows = plan.map((p) => statementLineRow({ ...p, inboxItemId: sentIds.get(p.fingerprint) ?? p.inboxItemId }));
  const { error } = await db.from("statement_lines").upsert(rows, { onConflict: "user_id,fingerprint" });
  if (error) return { sent: toSend.length, error: MISSING.includes(error.code) ? STATEMENT_MIGRATION_HINT : error.message };
  return { sent: toSend.length, error: null };
}
