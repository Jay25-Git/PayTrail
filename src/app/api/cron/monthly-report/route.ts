import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { currentISTMonth, monthTitle, prevMonth } from "@/lib/date";
import { formatINR } from "@/lib/money";
import { generateMonthlyReport } from "@/lib/reports/generate";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 300;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // never open when the secret is not configured
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Emails the finished PDF through the Resend REST API. Returns true when Resend accepted it. */
async function emailReport(args: {
  to: string;
  businessName: string;
  month: string;
  total: number;
  count: number;
  pdf: Buffer;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const title = monthTitle(args.month);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `monthly-${args.month}-${args.to}`,
    },
    body: JSON.stringify({
      from: process.env.REPORT_EMAIL_FROM ?? "PayTrail <onboarding@resend.dev>",
      to: [args.to],
      subject: `${args.businessName}: expenses for ${title}`,
      html: `<p>Your PayTrail report for <strong>${title}</strong> is attached.</p><p>Total expenses: <strong>${formatINR(args.total)}</strong> across ${args.count} payments.</p>`,
      attachments: [{ filename: `PayTrail-${args.month}.pdf`, content: args.pdf.toString("base64") }],
    }),
  });
  return res.ok;
}

/**
 * Vercel Cron (0 1 1 * *, which is 06:30 IST on the 1st). Builds last month's report for
 * every business. Each business is isolated: one failure does not stop the others.
 */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const month = prevMonth(currentISTMonth());
  const admin = createAdminClient();

  const { data: businesses, error } = await admin.from("businesses").select("id, name, project_label, owner_id");
  if (error) return NextResponse.json({ error: "Could not list businesses" }, { status: 500 });

  const results: Array<{ businessId: string; generated: boolean; emailed: boolean }> = [];

  for (const b of (businesses ?? []) as Array<{ id: string; name: string; project_label: string; owner_id: string }>) {
    let generated = false;
    let emailed = false;
    try {
      const report = await generateMonthlyReport(
        admin,
        { id: b.id, name: b.name, projectLabel: b.project_label },
        month,
      );
      generated = true;

      // The report goes to this business's owner only, never to a shared address.
      if (process.env.RESEND_API_KEY) {
        const { data: owner } = await admin.auth.admin.getUserById(b.owner_id);
        const to = owner?.user?.email;
        if (to) {
          emailed = await emailReport({
            to,
            businessName: b.name,
            month,
            total: report.total,
            count: report.count,
            pdf: report.pdf,
          });
          if (emailed) {
            await admin
              .from("monthly_reports")
              .update({ emailed_at: new Date().toISOString() })
              .eq("business_id", b.id)
              .eq("month", month);
          }
        }
      }
    } catch {
      // Recorded in the response below; details are deliberately not logged
    }
    results.push({ businessId: b.id, generated, emailed });
  }

  return NextResponse.json({ month, results });
}
