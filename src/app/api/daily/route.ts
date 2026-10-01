import { NextResponse } from "next/server";
import { jsonError, requireContext } from "@/lib/api";
import { MONTH_PATTERN, averagingDays, currentISTMonth, monthRangeIso } from "@/lib/date";
import { fetchCountedTransactions } from "@/lib/reports/data";
import { dailyAverage, dailyBreakdown, summarize } from "@/lib/reports/summary";
import type { DailyResponse } from "@/lib/types";

/** Day-to-day totals for one IST month, with the category split of each day. */
export async function GET(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const month = new URL(request.url).searchParams.get("month") ?? currentISTMonth();
  if (!MONTH_PATTERN.test(month)) return jsonError("Invalid month", 400);

  try {
    const rows = await fetchCountedTransactions(supabase, business.id, monthRangeIso(month));
    const summary = summarize(rows);
    const body: DailyResponse = {
      month,
      total: summary.total,
      count: summary.count,
      dailyAverage: dailyAverage(summary.total, averagingDays(month)),
      days: dailyBreakdown(rows).map((d) => ({
        day: d.day,
        total: d.total,
        count: d.count,
        running: d.running,
        categories: d.categories.map((c) => ({ name: c.name, total: c.total })),
      })),
    };
    return NextResponse.json(body);
  } catch {
    return jsonError("Could not load daily totals", 500);
  }
}
