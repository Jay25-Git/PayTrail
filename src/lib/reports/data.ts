import type { SupabaseClient } from "@supabase/supabase-js";
import { TRANSACTION_COLUMNS, toTransaction } from "@/lib/transactions";
import type { Transaction } from "@/lib/types";

export type FetchOptions = {
  /** Inclusive lower bound, ISO with offset. */
  from?: string;
  /** Exclusive upper bound, ISO with offset. */
  to?: string;
  siteId?: string;
  payeeId?: string;
};

const CHUNK = 1000;

/**
 * All live, counted (paid or verified) transactions of one business, oldest first.
 * Pages through results because PostgREST caps a single response. Works with the
 * user client (RLS) and the admin client (cron); the business filter is always explicit.
 */
export async function fetchCountedTransactions(
  supabase: SupabaseClient,
  businessId: string,
  options: FetchOptions = {},
): Promise<Transaction[]> {
  const rows: Transaction[] = [];
  for (let offset = 0; ; offset += CHUNK) {
    let q = supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .eq("business_id", businessId)
      .is("deleted_at", null)
      .in("status", ["paid", "verified"]);
    if (options.from) q = q.gte("paid_at", options.from);
    if (options.to) q = q.lt("paid_at", options.to);
    if (options.siteId) q = q.eq("site_id", options.siteId);
    if (options.payeeId) q = q.eq("payee_id", options.payeeId);

    const { data, error } = await q
      .order("paid_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + CHUNK - 1);
    if (error) throw new Error(error.message);

    const page = (data ?? []).map(toTransaction);
    rows.push(...page);
    if (page.length < CHUNK) break;
  }
  return rows;
}
