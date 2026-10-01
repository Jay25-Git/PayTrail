import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireContext } from "@/lib/api";
import { fetchCountedTransactions } from "@/lib/reports/data";
import { summarize } from "@/lib/reports/summary";
import type { LedgerResponse } from "@/lib/types";

const LIMIT = 300;

const querySchema = z
  .object({ site: z.uuid().optional(), payee: z.uuid().optional() })
  .refine((q) => Boolean(q.site) !== Boolean(q.payee), "Pass either site or payee");

/** Ledger of one site or one person: totals split by type, by category, and the payments. */
export async function GET(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    site: params.get("site") ?? undefined,
    payee: params.get("payee") ?? undefined,
  });
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);

  try {
    const rows = await fetchCountedTransactions(supabase, business.id, {
      siteId: parsed.data.site,
      payeeId: parsed.data.payee,
    });
    const summary = summarize(rows);
    const newestFirst = [...rows].reverse();
    const body: LedgerResponse = {
      total: summary.total,
      count: summary.count,
      byType: summary.byType,
      byCategory: summary.byCategory.map((c) => ({ name: c.name, total: c.total, count: c.count })),
      items: newestFirst.slice(0, LIMIT),
      truncated: newestFirst.length > LIMIT,
    };
    return NextResponse.json(body);
  } catch {
    return jsonError("Could not load the ledger", 500);
  }
}
