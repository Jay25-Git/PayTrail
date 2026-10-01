import { istDayOf, daysInMonth } from "@/lib/date";
import { fromPaise, toPaise } from "@/lib/money";
import { TRANSACTION_TYPES, type Transaction, type TransactionType } from "@/lib/types";

/**
 * Pure aggregation over transactions. Callers pass only rows that count as expenses
 * (status paid or verified, not deleted). All sums are done in integer paise.
 */

export type Bucket = { key: string; name: string; total: number; count: number };

export type TypeTotals = Record<TransactionType, { total: number; count: number }>;

export type Summary = {
  total: number;
  count: number;
  byType: TypeTotals;
  byCategory: Bucket[];
  bySite: Bucket[];
  byPayee: Bucket[];
  /** needs_review or no proof */
  unresolved: number;
};

type Acc = Map<string, { name: string; paise: number; count: number }>;

function add(acc: Acc, key: string, name: string, paise: number) {
  const cur = acc.get(key) ?? { name, paise: 0, count: 0 };
  cur.paise += paise;
  cur.count += 1;
  acc.set(key, cur);
}

function toBuckets(acc: Acc): Bucket[] {
  return [...acc.entries()]
    .map(([key, v]) => ({ key, name: v.name, total: fromPaise(v.paise), count: v.count }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

export function emptyTypeTotals(): TypeTotals {
  return Object.fromEntries(TRANSACTION_TYPES.map((t) => [t, { total: 0, count: 0 }])) as TypeTotals;
}

export function summarize(rows: Transaction[]): Summary {
  let totalPaise = 0;
  let unresolved = 0;
  const typePaise = Object.fromEntries(TRANSACTION_TYPES.map((t) => [t, { paise: 0, count: 0 }])) as Record<
    TransactionType,
    { paise: number; count: number }
  >;
  const categories: Acc = new Map();
  const sites: Acc = new Map();
  const payees: Acc = new Map();

  for (const tx of rows) {
    const paise = toPaise(tx.amount);
    totalPaise += paise;
    typePaise[tx.type].paise += paise;
    typePaise[tx.type].count += 1;
    add(categories, tx.category?.id ?? "none", tx.category?.name ?? "Uncategorised", paise);
    add(sites, tx.site?.id ?? "none", tx.site?.name ?? "No site", paise);
    add(payees, tx.payee?.id ?? "none", tx.payee?.name ?? "Unknown payee", paise);
    if (tx.needs_review || !tx.has_proof) unresolved += 1;
  }

  const byType = emptyTypeTotals();
  for (const t of TRANSACTION_TYPES) {
    byType[t] = { total: fromPaise(typePaise[t].paise), count: typePaise[t].count };
  }

  return {
    total: fromPaise(totalPaise),
    count: rows.length,
    byType,
    byCategory: toBuckets(categories),
    bySite: toBuckets(sites),
    byPayee: toBuckets(payees),
    unresolved,
  };
}

export type DayRow = {
  day: string; // yyyy-mm-dd (IST)
  total: number;
  count: number;
  categories: Bucket[];
  running: number;
};

/**
 * One row per IST day that has spend, in date order, with the category split
 * and a running total for the month.
 */
export function dailyBreakdown(rows: Transaction[]): DayRow[] {
  const byDay = new Map<string, Transaction[]>();
  for (const tx of rows) {
    const day = istDayOf(tx.paid_at);
    const list = byDay.get(day);
    if (list) list.push(tx);
    else byDay.set(day, [tx]);
  }

  let runningPaise = 0;
  return [...byDay.keys()].sort().map((day) => {
    const dayRows = byDay.get(day) ?? [];
    const cats: Acc = new Map();
    let dayPaise = 0;
    for (const tx of dayRows) {
      const paise = toPaise(tx.amount);
      dayPaise += paise;
      add(cats, tx.category?.id ?? "none", tx.category?.name ?? "Uncategorised", paise);
    }
    runningPaise += dayPaise;
    return {
      day,
      total: fromPaise(dayPaise),
      count: dayRows.length,
      categories: toBuckets(cats),
      running: fromPaise(runningPaise),
    };
  });
}

/** Percent change from previous to current; null when there is nothing to compare against. */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** Average per day to two decimals, computed in paise. */
export function dailyAverage(total: number, days: number): number {
  if (days <= 0) return 0;
  return fromPaise(Math.round(toPaise(total) / days));
}

/** Every day of the month (yyyy-mm-dd), for charts that should show zero-spend days too. */
export function allDaysOfMonth(month: string): string[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
