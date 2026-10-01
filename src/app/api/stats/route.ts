import { NextResponse } from "next/server";
import { jsonError, requireContext } from "@/lib/api";
import { averagingDays, currentISTMonth, istDayOf, istToday, monthRangeIso, prevMonth } from "@/lib/date";
import { fetchCountedTransactions } from "@/lib/reports/data";
import { dailyAverage, percentChange, summarize } from "@/lib/reports/summary";
import { sumAmounts } from "@/lib/money";
import { TRANSACTION_COLUMNS, toTransaction } from "@/lib/transactions";
import type { StatsResponse } from "@/lib/types";

/**
 * Dashboard numbers for the active business. Day and month boundaries are IST.
 * Totals count only paid and verified payments.
 */
export async function GET() {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const today = istToday();
  const month = currentISTMonth();
  const lastMonth = prevMonth(month);
  const range = monthRangeIso(month);
  const lastRange = monthRangeIso(lastMonth);

  try {
    const [monthRows, lastMonthRows, reviewRes, recentRes] = await Promise.all([
      fetchCountedTransactions(supabase, business.id, range),
      fetchCountedTransactions(supabase, business.id, lastRange),
      supabase
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id)
        .is("deleted_at", null)
        .eq("needs_review", true),
      supabase
        .from("transactions")
        .select(TRANSACTION_COLUMNS)
        .eq("business_id", business.id)
        .is("deleted_at", null)
        .order("paid_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(10),
    ]);
    if (reviewRes.error || recentRes.error) throw new Error("query failed");

    const summary = summarize(monthRows);
    const lastTotal = sumAmounts(lastMonthRows.map((r) => r.amount));
    const todayRows = monthRows.filter((r) => istDayOf(r.paid_at) === today);
    const real = (name: string) => name !== "Uncategorised" && name !== "No site";
    const topCategory = summary.byCategory.find((b) => real(b.name));
    const topSite = summary.bySite.find((b) => real(b.name));

    const body: StatsResponse = {
      today: { date: today, total: sumAmounts(todayRows.map((r) => r.amount)), count: todayRows.length },
      month: {
        month,
        total: summary.total,
        count: summary.count,
        advances: summary.byType.advance.total,
        reimbursements: summary.byType.reimbursement.total,
        dailyAverage: dailyAverage(summary.total, averagingDays(month)),
      },
      lastMonth: { month: lastMonth, total: lastTotal, changePct: percentChange(summary.total, lastTotal) },
      topCategory: topCategory ? { name: topCategory.name, total: topCategory.total } : null,
      topSite: topSite ? { name: topSite.name, total: topSite.total } : null,
      needsReview: reviewRes.count ?? 0,
      recent: (recentRes.data ?? []).map(toTransaction),
    };
    return NextResponse.json(body);
  } catch {
    return jsonError("Could not load the dashboard", 500);
  }
}
