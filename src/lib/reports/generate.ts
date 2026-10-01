import type { SupabaseClient } from "@supabase/supabase-js";
import { averagingDays, monthRangeIso, prevMonth } from "@/lib/date";
import { renderMonthlyReportPdf } from "@/lib/pdf/monthlyReport";
import { sumAmounts } from "@/lib/money";
import { fetchCountedTransactions } from "@/lib/reports/data";
import { dailyAverage, dailyBreakdown, percentChange, summarize } from "@/lib/reports/summary";

export const REPORTS_BUCKET = "reports";

export type ReportBusiness = { id: string; name: string; projectLabel: string };

export type GeneratedReport = {
  month: string;
  path: string;
  total: number;
  count: number;
  generatedAt: string;
  pdf: Buffer;
};

/** Storage path: {business_id}/{yyyy}/{yyyy-mm}.pdf */
export function reportPath(businessId: string, month: string): string {
  return `${businessId}/${month.slice(0, 4)}/${month}.pdf`;
}

/**
 * Builds the PDF for one business and IST month, uploads it to the private `reports`
 * bucket (replacing any earlier version) and upserts the monthly_reports row.
 * Pass the user client for a manual run (RLS applies) or the admin client from cron;
 * every query and write is scoped to business.id either way.
 */
export async function generateMonthlyReport(
  supabase: SupabaseClient,
  business: ReportBusiness,
  month: string,
): Promise<GeneratedReport> {
  const [rows, previousRows] = await Promise.all([
    fetchCountedTransactions(supabase, business.id, monthRangeIso(month)),
    fetchCountedTransactions(supabase, business.id, monthRangeIso(prevMonth(month))),
  ]);

  const summary = summarize(rows);
  const previousTotal = sumAmounts(previousRows.map((r) => r.amount));

  const pdf = await renderMonthlyReportPdf({
    businessName: business.name,
    projectLabel: business.projectLabel,
    month,
    generatedAt: new Date(),
    summary,
    previousTotal,
    changePct: percentChange(summary.total, previousTotal),
    dailyAverage: dailyAverage(summary.total, averagingDays(month)),
    days: dailyBreakdown(rows),
    rows,
  });

  const path = reportPath(business.id, month);
  const upload = await supabase.storage
    .from(REPORTS_BUCKET)
    .upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (upload.error) throw new Error("Could not store the report");

  const generatedAt = new Date().toISOString();
  const { error } = await supabase.from("monthly_reports").upsert(
    {
      business_id: business.id,
      month,
      file_path: path,
      total_amount: summary.total,
      payment_count: summary.count,
      generated_at: generatedAt,
    },
    { onConflict: "business_id,month" },
  );
  if (error) throw new Error("Could not record the report");

  return { month, path, total: summary.total, count: summary.count, generatedAt, pdf };
}
