import type { SupabaseClient } from "@supabase/supabase-js";

export type PayeeMatch = {
  id: string;
  name: string;
  upi_id: string | null;
  default_category_id: string | null;
  is_personal: boolean;
  match_type: "upi" | "name";
  score: number;
};

/**
 * Finds the existing payee for an extracted UPI ID and/or name:
 * exact UPI ID first, then pg_trgm name similarity > 0.6 (see 0002_payee_match.sql).
 * Always scoped to one business.
 */
export async function matchPayee(
  supabase: SupabaseClient,
  businessId: string,
  query: { upiId?: string | null; name?: string | null },
): Promise<PayeeMatch | null> {
  const { data, error } = await supabase.rpc("match_payee", {
    p_business_id: businessId,
    p_upi_id: query.upiId ?? null,
    p_name: query.name ?? null,
  });
  if (error) throw new Error("Could not match payee");
  const rows = (data ?? []) as PayeeMatch[];
  return rows[0] ?? null;
}
