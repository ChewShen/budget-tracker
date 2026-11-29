// Page numbers to show: always the first and last, the current one and its neighbours, with "…"
// for the gaps. 1 … 4 5 6 … 12
export function pageList(current: number, total: number): (number | "…")[] {
  const pages: (number | "…")[] = [];
  for (let p = 1; p <= total; p++) {
    if (p === 1 || p === total || Math.abs(p - current) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  return pages;
}
