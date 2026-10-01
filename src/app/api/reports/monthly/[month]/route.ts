import { NextResponse } from "next/server";
import { jsonError, requireContext } from "@/lib/api";
import { MONTH_PATTERN, currentISTMonth, monthTitle } from "@/lib/date";
import { REPORTS_BUCKET, generateMonthlyReport } from "@/lib/reports/generate";

export const runtime = "nodejs";
export const maxDuration = 60;

type Params = { params: Promise<{ month: string }> };

/** GET: short-lived signed link to an existing monthly PDF. */
export async function GET(_request: Request, { params }: Params) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const month = (await params).month;
  if (!MONTH_PATTERN.test(month)) return jsonError("Invalid month", 400);

  const { data: report, error } = await supabase
    .from("monthly_reports")
    .select("file_path, total_amount, payment_count, generated_at")
    .eq("business_id", business.id)
    .eq("month", month)
    .maybeSingle();
  if (error) return jsonError("Could not load the report", 500);
  if (!report) return jsonError("This month has not been generated yet", 404);

  const row = report as { file_path: string; total_amount: number; payment_count: number; generated_at: string };
  const signed = await supabase.storage.from(REPORTS_BUCKET).createSignedUrl(row.file_path, 300, {
    download: `PayTrail-${month}.pdf`,
  });
  if (signed.error || !signed.data) return jsonError("Could not open the report", 500);

  return NextResponse.json({
    url: signed.data.signedUrl,
    month,
    total: Number(row.total_amount),
    count: row.payment_count,
    generatedAt: row.generated_at,
  });
}

/** POST: generate the report for a month, or regenerate it (replaces the stored PDF). */
export async function POST(_request: Request, { params }: Params) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const month = (await params).month;
  if (!MONTH_PATTERN.test(month)) return jsonError("Invalid month", 400);
  if (month > currentISTMonth()) return jsonError(`${monthTitle(month)} has not started yet`, 400);

  try {
    const report = await generateMonthlyReport(
      supabase,
      { id: business.id, name: business.name, projectLabel: business.projectLabel },
      month,
    );
    return NextResponse.json(
      {
        month: report.month,
        total: report.total,
        count: report.count,
        generatedAt: report.generatedAt,
      },
      { status: 201 },
    );
  } catch {
    return jsonError("Could not generate the report. Try again.", 500);
  }
}
