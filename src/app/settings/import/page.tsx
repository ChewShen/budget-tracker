"use client";

import { useRef, useState } from "react";
import { Copy, FileText, Lock, X } from "lucide-react";
import { useBudget } from "@/lib/budget-context";
import { groupRows, PdfPasswordError, readPdfPages, rowsAsText, type PdfRow } from "@/lib/pdf-rows";
import { parseTng, type TngLine } from "@/lib/statements/tng";
import { cn, formatCurrency } from "@/lib/utils";
import { Pager } from "@/components/pager";

const PER_PAGE = 20;

// Opens a bank or e-wallet statement and shows the transactions read from it (TnG so far), with
// the raw text rows underneath for building the other banks' readers. Everything stays on this device: the file isn't uploaded or saved.
export default function StatementReaderPage() {
  const { showToast } = useBudget();
  const [file, setFile] = useState<File | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<PdfRow[] | null>(null);
  const [tng, setTng] = useState<TngLine[] | null>(null);
  const [text, setText] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [showRows, setShowRows] = useState(false);
  const [listPage, setListPage] = useState(1);
  const listRef = useRef<HTMLElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const read = async (f: File, pw?: string) => {
    setIsBusy(true);
    setError(null);
    try {
      const pdf = await readPdfPages(await f.arrayBuffer(), pw);
      const result = pdf.flatMap((p) => groupRows(p.items, p.page));
      setRows(result);
      setTng(parseTng(pdf));
      setListPage(1);
      setText(rowsAsText(result));
      setNeedsPassword(false);
    } catch (e) {
      setRows(null);
      setTng(null);
      if (e instanceof PdfPasswordError) {
        setNeedsPassword(true);
        if (e.wrong) setError(e.message);
      } else setError("Couldn't read this file. Is it a PDF statement?");
    } finally {
      setIsBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ tone: "default", message: "Rows copied" });
    } catch {
      textRef.current?.select();
      showToast({ tone: "error", message: "Couldn't copy. The text is selected: copy it by hand." });
    }
  };

  const pageCount = tng ? Math.ceil(tng.length / PER_PAGE) : 0;
  const goToPage = (p: number) => {
    setListPage(p);
    listRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const pages = rows ? new Set(rows.map((r) => r.page)).size : 0;

  return (
    <>
      <section className="card p-5 sm:p-6">
        <h3 className="text-[15px] font-semibold">What the app sees in a PDF</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Open a TnG statement to see the transactions the app reads from it.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:brightness-95">
            <FileText className="h-4 w-4" /> Choose a PDF
            <input
              id="statement-file"
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setPassword("");
                setNeedsPassword(false);
                setRows(null);
                setTng(null);
                setShowRows(false);
                if (f) void read(f);
              }}
            />
          </label>
          {file && <span className="min-w-0 truncate text-sm text-muted-foreground">{file.name}</span>}
        </div>

        {needsPassword && file && (
          <form
            className="mt-4 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void read(file, password);
            }}
          >
            <label className="min-w-0 flex-1 text-sm" htmlFor="statement-password">
              <span className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="h-3 w-3" /> This PDF has a password (often your IC or date of birth)
              </span>
              <input
                id="statement-password"
                type="password"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={!password || isBusy}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Open
            </button>
          </form>
        )}

        {isBusy && <p className="mt-3 text-sm text-muted-foreground">Reading…</p>}
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </section>

      {tng && (
        <section ref={listRef} className="card scroll-mt-20 overflow-hidden">
          <div className="p-5 pb-3 sm:p-6 sm:pb-3">
            <h3 className="text-[15px] font-semibold">
              {tng.length} TnG transaction{tng.length === 1 ? "" : "s"}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Reloads and moves to and from GO+ are your own money moving, so they won&apos;t count as spending. Failed
              payments are left out.
            </p>
          </div>
          <ul className="divide-y border-t">
            {tng.slice((listPage - 1) * PER_PAGE, listPage * PER_PAGE).map((l, i) => (
              <li key={i} className="flex items-start gap-3 px-5 py-2.5 sm:px-6">
                <span className="w-12 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
                  {l.date.slice(8)}/{l.date.slice(5, 7)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{l.description || l.type}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {l.type}
                    {l.transfer && " · your own money"}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 text-sm font-medium tabular-nums",
                    l.transfer ? "text-muted-foreground" : l.direction === "in" && "text-success"
                  )}
                >
                  {l.direction === "in" ? "+" : "−"}
                  {formatCurrency(l.amount)}
                </span>
              </li>
            ))}
          </ul>
          {pageCount > 1 && (
            <div className="border-t px-5 py-3 sm:px-6">
              <Pager page={listPage} pageCount={pageCount} onPage={goToPage} />
              <p className="mt-1 text-center text-xs text-muted-foreground">
                {(listPage - 1) * PER_PAGE + 1}–{Math.min(listPage * PER_PAGE, tng.length)} of {tng.length}
              </p>
            </div>
          )}
        </section>
      )}

      {rows && tng && (
        <button
          onClick={() => setShowRows((v) => !v)}
          className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {showRows ? "Hide the raw text rows" : "Show the raw text rows"}
        </button>
      )}

      {rows && (!tng || showRows) && (
        <>
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-semibold">
                {rows.length} rows on {pages} page{pages === 1 ? "" : "s"}
              </h3>
              <div className="flex items-center gap-2">
                <button onClick={copy} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition hover:bg-secondary">
                  <Copy className="h-3.5 w-3.5" /> Copy rows
                </button>
                {tng && (
                  <button
                    onClick={() => setShowRows(false)}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition hover:bg-secondary"
                  >
                    <X className="h-3.5 w-3.5" /> Close
                  </button>
                )}
              </div>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              To share a few rows for building the reader: edit them below first, replacing your name, account numbers and
              anything else private (keep the layout: dates, columns, signs). Then copy.
            </p>
            <textarea
              id="statement-rows"
              ref={textRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              rows={12}
              className="mt-3 w-full rounded-xl border bg-background p-3 font-mono text-[11px] leading-relaxed"
            />
          </section>

          <section className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Page · y</th>
                    <th className="px-3 py-2 font-medium">Text (x = from the left edge)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t align-top">
                      <td className="whitespace-nowrap px-3 py-1.5 text-muted-foreground">
                        p{r.page} · {r.y}
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {r.cells.map((c, j) => (
                            <span key={j} className="whitespace-nowrap">
                              <span className="text-muted-foreground">{c.x}</span> {c.text}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
