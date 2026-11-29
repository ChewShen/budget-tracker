import { differenceInCalendarDays, parseISO } from "date-fns";
import { normalizeMerchant } from "./ingest";

// Matches the lines of a bank or e-wallet statement against what's already logged (expenses, and
// Inbox items waiting to be confirmed), so only what was really missed needs adding. Pure
// functions: the statement is read in the browser, and this runs on what was read.

export interface StatementLine {
  account: string; // "tng", "ryt", "publicbank", …
  date: string; // YYYY-MM-DD, as printed on the statement
  amount: number; // always positive; direction says which way
  direction: "out" | "in";
  description: string;
  reference?: string | null;
  balance?: number | null; // running balance after this line, when the statement shows one
  transfer?: boolean; // the statement's reader knows it's between your own accounts (e.g. a TnG reload)
}

// Something already in the app that a statement line could be.
export interface Logged {
  id: string;
  kind: "expense" | "inbox";
  date: string; // YYYY-MM-DD
  amount: number | null; // an Inbox item may not have one yet
  description?: string | null; // an expense's note, or an Inbox item's merchant
  reference?: string | null;
  account?: string | null; // which account paid, when known (e.g. the card an Apple Pay tap used)
}

export type LineStatus =
  | "matched" // already logged
  | "check" // probably logged: same amount a few days apart, worth a look
  | "mismatch" // logged with a different amount
  | "missing" // not in the app: send to the Inbox
  | "money-in" // salary, refunds, interest: not spending
  | "transfer" // between your own accounts, e.g. a TnG reload: the spending shows up elsewhere
  | "seen"; // imported before

export interface LineResult {
  line: StatementLine;
  fingerprint: string;
  status: LineStatus;
  match?: Logged;
  why: string;
}

export interface Reconciliation {
  lines: LineResult[];
  // Logged on this account during the statement's dates, but on no line. Usually a mistake or a
  // duplicate, since the account is known. (Expenses with no account, like cash, aren't listed.)
  onlyInApp: Logged[];
}

export interface ReconcileOptions {
  seen?: Set<string>; // fingerprints imported before
  transferPatterns?: string[]; // descriptions that mean "to my own account", e.g. "TNG EWALLET RELOAD"
  lateDays?: number; // how many days after paying a card charge may post (default 3)
}

const sen = (rm: number) => Math.round(rm * 100);
const days = (from: string, to: string) => differenceInCalendarDays(parseISO(to), parseISO(from));
const cleanRef = (r?: string | null) => (r ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "") || null;

// Words on statements that say how you paid, not where.
const NOISE = new Set([
  "POS", "PURCHASE", "PAYMENT", "DUITNOW", "QR", "CARD", "DEBIT", "CREDIT", "TRANSFER", "TRF", "FPX",
  "JOMPAY", "IBG", "VISA", "MASTERCARD", "MASTER", "APPLE", "PAY", "SDN", "BHD", "PLT", "ENTERPRISE",
  "TRADING", "MALAYSIA", "KUALA", "LUMPUR", "SELANGOR", "THE", "AND", "FROM", "MYR", "REF", "ONLINE",
]);
const words = (s?: string | null) =>
  new Set(normalizeMerchant(s ?? "").split(" ").filter((w) => w.length >= 3 && !/\d/.test(w) && !NOISE.has(w)));

// Do two descriptions name the same shop? One distinctive word in common is enough
// ("TEALIVE SUNWAY" on the statement, "Tealive" from Apple Pay).
export function sameMerchant(a?: string | null, b?: string | null): boolean {
  const wa = words(a);
  for (const w of words(b)) if (wa.has(w)) return true;
  return false;
}

// A line's identity, so importing the same statement again finds it. The running balance keeps
// two identical purchases on the same day apart; without one, the second gets "#2".
export function fingerprints(lines: StatementLine[]): string[] {
  const count = new Map<string, number>();
  return lines.map((l) => {
    const base = [
      l.account,
      l.date,
      l.direction === "in" ? "+" : "-",
      sen(l.amount),
      normalizeMerchant(l.description),
      l.balance == null ? "" : sen(l.balance),
    ].join("|");
    const n = (count.get(base) ?? 0) + 1;
    count.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

interface Pair {
  line: number;
  logged: number;
  score: number;
  status: "matched" | "check" | "mismatch";
  why: string;
}

// How well a logged item fits a statement line, or null if it can't be that line.
function pair(line: StatementLine, item: Logged, lateDays: number): Omit<Pair, "line" | "logged"> | null {
  if (item.account && item.account !== line.account) return null; // paid from another account
  const gap = days(item.date, line.date); // > 0: the line posted after you logged it
  const sameAmount = item.amount != null && sen(item.amount) === sen(line.amount);
  const ref = cleanRef(line.reference);
  if (ref && ref === cleanRef(item.reference)) {
    return sameAmount
      ? { score: 100, status: "matched", why: "same reference" }
      : { score: 95, status: "mismatch", why: "same reference, different amount" };
  }
  if (Math.abs(gap) > lateDays + 1) return null;
  const shop = sameMerchant(line.description, item.description);
  if (sameAmount && gap === 0) return { score: shop ? 90 : 80, status: "matched", why: shop ? "same amount, day and shop" : "same amount and day" };
  if (sameAmount && gap >= -1 && gap <= lateDays) {
    // A few days apart is normal for cards. It's sure enough when the shop or the card agrees.
    const sure = shop || item.account === line.account;
    const apart = `${Math.abs(gap)} day${Math.abs(gap) === 1 ? "" : "s"} apart`;
    return { score: (sure ? 70 : 60) - Math.abs(gap), status: sure ? "matched" : "check", why: `same amount, ${apart}` };
  }
  if (shop && item.amount != null && Math.abs(gap) <= 1) return { score: 40 - Math.abs(gap), status: "mismatch", why: "same shop, different amount" };
  return null;
}

export function reconcile(lines: StatementLine[], logged: Logged[], opts: ReconcileOptions = {}): Reconciliation {
  const lateDays = opts.lateDays ?? 3;
  const transfers = (opts.transferPatterns ?? []).map(normalizeMerchant).filter(Boolean);
  const keys = fingerprints(lines);
  const results: (LineResult | null)[] = lines.map(() => null);

  // Set aside what isn't spending, or was imported before.
  const open: number[] = [];
  lines.forEach((line, i) => {
    const fingerprint = keys[i];
    const desc = ` ${normalizeMerchant(line.description)} `;
    if (opts.seen?.has(fingerprint)) results[i] = { line, fingerprint, status: "seen", why: "imported before" };
    else if (line.transfer) results[i] = { line, fingerprint, status: "transfer", why: "between your own accounts" };
    else if (line.direction === "in") results[i] = { line, fingerprint, status: "money-in", why: "money in" };
    else if (transfers.some((t) => desc.includes(` ${t} `)))
      results[i] = { line, fingerprint, status: "transfer", why: "to your own account" };
    else open.push(i);
  });

  // Every possible pairing, best first; each line and each logged item is used at most once, so
  // two identical coffees on the same day can't both claim one line.
  const pairs: Pair[] = [];
  for (const i of open)
    logged.forEach((item, j) => {
      const p = pair(lines[i], item, lateDays);
      if (p) pairs.push({ line: i, logged: j, ...p });
    });
  pairs.sort((a, b) => b.score - a.score || a.line - b.line || a.logged - b.logged);
  const usedItems = new Set<number>();
  for (const p of pairs) {
    if (results[p.line] || usedItems.has(p.logged)) continue;
    usedItems.add(p.logged);
    results[p.line] = { line: lines[p.line], fingerprint: keys[p.line], status: p.status, match: logged[p.logged], why: p.why };
  }
  for (const i of open)
    results[i] ??= { line: lines[i], fingerprint: keys[i], status: "missing", why: "not in the app" };

  // Logged on this statement's account within its dates, but on no line.
  const accounts = new Set(lines.map((l) => l.account));
  const dates = lines.map((l) => l.date).sort();
  const onlyInApp = dates.length
    ? logged.filter(
        (item, j) => !usedItems.has(j) && item.account && accounts.has(item.account) && item.date >= dates[0] && item.date <= dates[dates.length - 1]
      )
    : [];

  return { lines: results as LineResult[], onlyInApp };
}
