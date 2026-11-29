"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { useBudget } from "@/lib/budget-context";
import { reconcile, type LineResult, type LineStatus } from "@/lib/reconcile";
import type { TngLine } from "@/lib/statements/tng";
import { canReopen, choicesFor, defaultChoice, planImport, type Choice } from "@/lib/statement-import";
import { loadMatchData, saveImport, STATEMENT_MIGRATION_HINT } from "@/lib/statement-store";
import { cn, formatCurrency } from "@/lib/utils";
import { Pager } from "@/components/pager";

const PER_PAGE = 20;

const STATUS: Record<LineStatus, { label: string; tone: string }> = {
  matched: { label: "Logged", tone: "bg-success/10 text-success" },
  check: { label: "Check", tone: "bg-warning/10 text-warning" },
  mismatch: { label: "Different amount", tone: "bg-warning/10 text-warning" },
  missing: { label: "Not logged", tone: "bg-danger/10 text-danger" },
  "money-in": { label: "Money in", tone: "bg-secondary text-muted-foreground" },
  transfer: { label: "Your own money", tone: "bg-secondary text-muted-foreground" },
  seen: { label: "Imported before", tone: "bg-secondary text-muted-foreground" },
};

const CHOICE_LABEL: Record<Choice, string> = {
  inbox: "Send to Inbox",
  same: "Same expense",
  skip: "Skip",
};

const needsYou = (r: LineResult) => r.status === "missing" || r.status === "check" || r.status === "mismatch";
const short = (date: string) => format(parseISO(date), "d/MM");

// A statement's lines next to what's logged: what's already there, what isn't, and what to look
// at. Importing sends the chosen lines to the Inbox and remembers the statement, so reading it
// again adds nothing. Without an account, it only lists the lines.
export function StatementMatch({ lines }: { lines: TngLine[] }) {
  const { mode, showToast } = useBudget();
  const isCloud = mode === "cloud";
  const [results, setResults] = useState<LineResult[] | null>(null);
  const [needsMigration, setNeedsMigration] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<"needs" | "all">("needs");
  const [page, setPage] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const listRef = useRef<HTMLElement>(null);

  const match = useCallback(async () => {
    if (!isCloud) return;
    setLoadError(null);
    try {
      const data = await loadMatchData(lines);
      const r = reconcile(lines, data.logged, { seen: data.seen }).lines;
      setResults(r);
      setRemoved(data.removed);
      setSkipped(data.skipped);
      setNeedsMigration(data.needsMigration);
      setChoices({});
      setFilter(r.some(needsYou) ? "needs" : "all");
      setPage(1);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Couldn't load your expenses to compare.");
    }
  }, [isCloud, lines]);

  useEffect(() => {
    void match();
  }, [match]);

  // Without matching (no account, or still loading), every line is listed as read.
  const shown: { line: TngLine; result: LineResult | null }[] = useMemo(() => {
    const all = lines.map((line, i) => ({ line, result: results?.[i] ?? null }));
    return results && filter === "needs" ? all.filter((x) => x.result && needsYou(x.result)) : all;
  }, [lines, results, filter]);

  const counts = useMemo(() => {
    const c: Partial<Record<LineStatus, number>> = {};
    for (const r of results ?? []) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [results]);
  const toLookAt = (counts.missing ?? 0) + (counts.check ?? 0) + (counts.mismatch ?? 0);

  const plan = useMemo(() => (results ? planImport(results, choices, removed, skipped) : []), [results, choices, removed, skipped]);
  const toInbox = plan.filter((p) => p.status === "inbox").length;

  const pageCount = Math.ceil(shown.length / PER_PAGE);
  const goToPage = (p: number) => {
    setPage(p);
    listRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const save = async () => {
    setIsSaving(true);
    const { sent, error } = await saveImport(plan);
    setIsSaving(false);
    if (error) {
      showToast({ tone: "error", message: error });
      if (!sent) return;
    } else showToast({ tone: "default", message: sent ? `Sent ${sent} to the Inbox` : "Statement remembered" });
    await match();
  };

  return (
    <section ref={listRef} className="card scroll-mt-20 overflow-hidden">
      <div className="p-5 pb-3 sm:p-6 sm:pb-3">
        <h3 className="text-[15px] font-semibold">
          {lines.length} TnG transaction{lines.length === 1 ? "" : "s"}
        </h3>
        {!isCloud && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            Comparing with your expenses and importing need an account. Reloads and moves to and from GO+ are your own money
            moving; failed payments are left out.
          </p>
        )}
        {isCloud && !results && !loadError && <p className="mt-0.5 text-xs text-muted-foreground">Comparing with your expenses…</p>}
        {loadError && <p className="mt-0.5 text-xs text-danger">{loadError}</p>}
        {results && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[
              counts.matched && `${counts.matched} already logged`,
              toLookAt && `${toLookAt} to look at`,
              counts.transfer && `${counts.transfer} your own money`,
              counts["money-in"] && `${counts["money-in"]} money in`,
              counts.seen && `${counts.seen} imported before`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {needsMigration && <p className="mt-2 rounded-xl bg-warning/10 px-3 py-2 text-xs text-warning">{STATEMENT_MIGRATION_HINT}</p>}
        {results && (
          <div className="mt-3 flex gap-1.5">
            {(["needs", "all"] as const).map((f) => (
              <button
                key={f}
                onClick={() => {
                  setFilter(f);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition",
                  filter === f ? "bg-foreground text-background" : "border hover:bg-secondary"
                )}
              >
                {f === "needs" ? `To look at (${toLookAt})` : `All (${lines.length})`}
              </button>
            ))}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="border-t px-5 py-6 text-center text-sm text-muted-foreground sm:px-6">
          Nothing to look at: everything is logged or set aside.
        </p>
      ) : (
        <ul className="divide-y border-t">
          {shown.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(({ line: l, result: r }, i) => {
            const wasRemoved = r ? removed.has(r.fingerprint) : false;
            const wasSkipped = r ? skipped.has(r.fingerprint) && canReopen(r) : false;
            const choice = r ? choices[r.fingerprint] ?? defaultChoice(r, wasRemoved, wasSkipped) : null;
            const options = r ? choicesFor(r, wasSkipped) : [];
            const chip = !r
              ? null
              : r.status === "matched" && r.match?.kind === "inbox"
                ? { label: "In Inbox", tone: STATUS.matched.tone }
                : wasSkipped
                  ? { label: "Skipped", tone: STATUS.seen.tone }
                  : STATUS[r.status];
            const quiet = l.transfer || r?.status === "seen" || r?.status === "money-in";
            return (
              <li key={`${page}-${i}`} className="px-5 py-2.5 sm:px-6">
                <div className="flex items-start gap-3">
                  <span className="w-10 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">{short(l.date)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{l.description || l.type}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {l.type}
                      {!r && l.transfer && " · your own money"}
                      {wasRemoved && r?.status === "missing" && " · removed since the last import"}
                      {r?.match && (
                        <>
                          {" · "}
                          {r.match.kind === "inbox" ? "in the Inbox" : "logged"}
                          {r.match.description ? ` as “${r.match.description}”` : ""}
                          {r.match.date !== l.date ? ` on ${short(r.match.date)}` : ""}
                          {r.status === "mismatch" && r.match.amount != null ? ` (${formatCurrency(r.match.amount)})` : ""}
                        </>
                      )}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={cn(
                        "text-sm font-medium tabular-nums",
                        quiet ? "text-muted-foreground" : l.direction === "in" && "text-success"
                      )}
                    >
                      {l.direction === "in" ? "+" : "−"}
                      {formatCurrency(l.amount)}
                    </span>
                    {r && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          chip?.tone
                        )}
                      >
                        {chip?.label}
                      </span>
                    )}
                  </span>
                </div>
                {r && options.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-[52px]">
                    {options.map((c) => (
                      <button
                        key={c}
                        onClick={() => setChoices((prev) => ({ ...prev, [r.fingerprint]: c }))}
                        aria-pressed={choice === c}
                        className={cn(
                          "rounded-full px-2.5 py-1 text-xs font-medium transition",
                          choice === c ? "bg-primary text-primary-foreground" : "border hover:bg-secondary"
                        )}
                      >
                        {CHOICE_LABEL[c]}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pageCount > 1 && (
        <div className="border-t px-5 py-3 sm:px-6">
          <Pager page={page} pageCount={pageCount} onPage={goToPage} />
          <p className="mt-1 text-center text-xs text-muted-foreground">
            {(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, shown.length)} of {shown.length}
          </p>
        </div>
      )}

      {results && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 sm:px-6">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            {plan.length === 0
              ? "This statement is already imported."
              : `Remembers ${plan.length} line${plan.length === 1 ? "" : "s"}, so importing this statement again adds nothing.${
                  toInbox ? " You add each one from the Inbox." : ""
                }`}
          </p>
          {plan.length > 0 ? (
            <button
              onClick={save}
              disabled={isSaving || needsMigration}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:brightness-95 disabled:opacity-50"
            >
              {isSaving ? "Importing…" : toInbox ? `Send ${toInbox} to Inbox` : "Mark as imported"}
            </button>
          ) : (
            <Link href="/inbox" className="rounded-full border px-4 py-2 text-sm font-medium transition hover:bg-secondary">
              Open the Inbox
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
