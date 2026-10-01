import { z } from "zod";
import { jsonError, requireContext } from "@/lib/api";
import { formatISTDate, istDayStart, istNextDayStart } from "@/lib/date";
import { renderExportPdf } from "@/lib/pdf/exportReport";
import { fetchCountedTransactions } from "@/lib/reports/data";
import { buildWorkbook } from "@/lib/reports/excel";
import { summarize } from "@/lib/reports/summary";

export const runtime = "nodejs";
export const maxDuration = 60;

const querySchema = z
  .object({
    format: z.enum(["xlsx", "pdf"]),
    site: z.uuid().optional(),
    payee: z.uuid().optional(),
    /** IST calendar days, inclusive. */
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((q) => !(q.site && q.payee), "Pass either site or payee, not both")
  .refine((q) => !q.from || !q.to || q.from <= q.to, "The start date must not be after the end date");

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "report";
}

/**
 * Excel or PDF export of counted payments (paid and verified), filtered by site (project),
 * person and/or an IST date range. Always scoped to the active business.
 */
export async function GET(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    format: params.get("format") ?? undefined,
    site: params.get("site") ?? undefined,
    payee: params.get("payee") ?? undefined,
    from: params.get("from") || undefined,
    to: params.get("to") || undefined,
  });
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);
  const q = parsed.data;

  try {
    let scopeName: string | null = null;
    let scopeKind = "";
    if (q.site) {
      const { data } = await supabase.from("sites").select("name").eq("business_id", business.id).eq("id", q.site).maybeSingle();
      if (!data) return jsonError(`${business.projectLabel} not found`, 404);
      scopeName = (data as { name: string }).name;
      scopeKind = business.projectLabel;
    } else if (q.payee) {
      const { data } = await supabase.from("payees").select("name").eq("business_id", business.id).eq("id", q.payee).maybeSingle();
      if (!data) return jsonError("Person not found", 404);
      scopeName = (data as { name: string }).name;
      scopeKind = "Person";
    }

    const rows = await fetchCountedTransactions(supabase, business.id, {
      siteId: q.site,
      payeeId: q.payee,
      from: q.from ? istDayStart(q.from) : undefined,
      to: q.to ? istNextDayStart(q.to) : undefined,
    });
    const summary = summarize(rows);

    const title = scopeName ? `${scopeKind}: ${scopeName}` : "Payments";
    const range =
      q.from || q.to
        ? `${q.from ? formatISTDate(istDayStart(q.from)) : "Start"} to ${q.to ? formatISTDate(istDayStart(q.to)) : "today"}`
        : "All dates";
    const fileBase = `paytrail-${slug(scopeName ?? business.name)}-${q.from ?? "start"}-${q.to ?? "today"}`;

    if (q.format === "xlsx") {
      const bytes = await buildWorkbook({
        businessName: business.name,
        title,
        subtitle: range,
        projectLabel: business.projectLabel,
        rows,
        summary,
      });
      return new Response(Buffer.from(bytes), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${fileBase}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const pdf = await renderExportPdf({ businessName: business.name, title, subtitle: range, rows, summary });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileBase}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return jsonError("Could not build the export", 500);
  }
}
