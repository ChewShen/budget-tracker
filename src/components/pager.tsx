"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { pageList } from "@/lib/page-list";

// A bar of pages under a long list. Hidden when everything fits on one page.
export function Pager({
  page,
  pageCount,
  onPage,
  className,
}: {
  page: number; // 1-based
  pageCount: number;
  onPage: (page: number) => void;
  className?: string;
}) {
  if (pageCount <= 1) return null;
  const step = "flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-sm tabular-nums transition";
  return (
    <nav aria-label="Pages" className={cn("flex items-center justify-center gap-1", className)}>
      <button
        onClick={() => onPage(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
        className={cn(step, "hover:bg-secondary disabled:opacity-40 disabled:hover:bg-transparent")}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pageList(page, pageCount).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className={cn(step, "text-muted-foreground")}>
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onPage(p)}
            aria-current={p === page ? "page" : undefined}
            className={cn(step, p === page ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-secondary")}
          >
            {p}
          </button>
        )
      )}
      <button
        onClick={() => onPage(page + 1)}
        disabled={page >= pageCount}
        aria-label="Next page"
        className={cn(step, "hover:bg-secondary disabled:opacity-40 disabled:hover:bg-transparent")}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
