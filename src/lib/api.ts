import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getActiveBusiness, type ActiveBusiness } from "@/lib/business";

export type ApiContext = {
  supabase: SupabaseClient;
  business: ActiveBusiness;
};

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/**
 * Resolves the signed-in user's active business from the session.
 * The business id is never taken from the request body or query string.
 */
export async function requireContext(): Promise<
  { ok: true; ctx: ApiContext } | { ok: false; response: NextResponse }
> {
  const business = await getActiveBusiness();
  if (!business) {
    return { ok: false, response: jsonError("Not signed in, or no business set up", 401) };
  }
  if (business.role === "worker") {
    return { ok: false, response: jsonError("Not allowed", 403) };
  }
  const supabase = await createClient();
  return { ok: true, ctx: { supabase, business } };
}

/** A category is usable if it is a global starter or belongs to this business. */
export async function categoryUsable(ctx: ApiContext, categoryId: string): Promise<boolean> {
  const { data } = await ctx.supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .or(`business_id.is.null,business_id.eq.${ctx.business.id}`)
    .maybeSingle();
  return Boolean(data);
}

export function isUniqueViolation(error: { code?: string } | null): boolean {
  return error?.code === "23505";
}

export function isForeignKeyViolation(error: { code?: string } | null): boolean {
  return error?.code === "23503";
}
