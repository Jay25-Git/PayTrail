import type { SupabaseClient } from "@supabase/supabase-js";
import { istDayStart, istNextDayStart } from "@/lib/date";
import { sumAmounts } from "@/lib/money";
import type { ApiContext } from "@/lib/api";
import { suggestCategory, type CategorySuggestion } from "@/lib/categorize";
import type { TransactionUpdateInput } from "@/lib/schemas";
import type { Transaction } from "@/lib/types";

/** Server-side helpers for transaction routes. */

export const TRANSACTION_COLUMNS =
  "id, amount, type, status, paid_at, utr, payee_id, site_id, category_id, note, screenshot_path, has_proof, needs_review, confidence, created_at, updated_at, payee:payees(id, name), site:sites(id, name), category:categories(id, name)";

type Ref = { id: string; name: string };
type RawRow = Omit<Transaction, "payee" | "site" | "category" | "amount"> & {
  amount: number | string;
  payee: Ref | Ref[] | null;
  site: Ref | Ref[] | null;
  category: Ref | Ref[] | null;
};

function one(ref: Ref | Ref[] | null): Ref | null {
  return Array.isArray(ref) ? (ref[0] ?? null) : ref;
}

export function toTransaction(row: unknown): Transaction {
  const r = row as RawRow;
  return {
    ...r,
    amount: Number(r.amount),
    payee: one(r.payee),
    site: one(r.site),
    category: one(r.category),
  };
}

export type TransactionFilters = {
  site?: string;
  payee?: string;
  category?: string;
  status?: string;
  from?: string;
  to?: string;
  /** "true" limits to rows waiting in the review queue. */
  needs_review?: string;
};

/** Live (not soft-deleted) rows of one business, with the list filters applied. */
export function filteredTransactions(
  supabase: SupabaseClient,
  businessId: string,
  filters: TransactionFilters,
  columns: string,
  options?: { count: "exact" },
) {
  let q = supabase
    .from("transactions")
    .select(columns, options)
    .eq("business_id", businessId)
    .is("deleted_at", null);
  if (filters.site) q = q.eq("site_id", filters.site);
  if (filters.payee) q = q.eq("payee_id", filters.payee);
  if (filters.category) q = q.eq("category_id", filters.category);
  if (filters.status) q = q.eq("status", filters.status);
  if (filters.needs_review === "true") q = q.eq("needs_review", true);
  if (filters.from) q = q.gte("paid_at", istDayStart(filters.from));
  if (filters.to) q = q.lt("paid_at", istNextDayStart(filters.to));
  return q;
}

/**
 * Sum of matching rows that count as expenses (paid or verified), in rupees.
 * Pages through amounts because PostgREST caps a single response.
 */
export async function sumFiltered(
  supabase: SupabaseClient,
  businessId: string,
  filters: TransactionFilters,
): Promise<number> {
  const chunk = 1000;
  const amounts: Array<number | string> = [];
  for (let offset = 0; ; offset += chunk) {
    const { data, error } = await filteredTransactions(supabase, businessId, filters, "amount")
      .in("status", ["paid", "verified"])
      .order("id")
      .range(offset, offset + chunk - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as Array<{ amount: number | string }>;
    for (const row of rows) amounts.push(row.amount);
    if (rows.length < chunk) break;
  }
  return sumAmounts(amounts);
}

function blankToNull(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const v = value?.trim();
  return v ? v : null;
}

/** Turns validated input into a DB patch: only provided keys, blanks to null, UTR upper-cased. */
export function toDbFields(input: TransactionUpdateInput): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const assign = (key: string, value: unknown) => {
    if (value !== undefined) out[key] = value;
  };
  assign("amount", input.amount);
  assign("type", input.type);
  assign("status", input.status);
  assign("paid_at", input.paid_at);
  assign("utr", input.utr === undefined ? undefined : (blankToNull(input.utr)?.toUpperCase() ?? null));
  assign("payee_id", input.payee_id === undefined ? undefined : (input.payee_id ?? null));
  assign("site_id", input.site_id === undefined ? undefined : (input.site_id ?? null));
  assign("category_id", input.category_id === undefined ? undefined : (input.category_id ?? null));
  assign("note", blankToNull(input.note));
  assign("screenshot_path", input.screenshot_path === undefined ? undefined : (input.screenshot_path ?? null));
  assign("screenshot_hash", input.screenshot_hash === undefined ? undefined : (input.screenshot_hash ?? null));
  assign("has_proof", input.has_proof);
  assign("needs_review", input.needs_review);
  return out;
}

/** Finds the live record that blocks a save because of a duplicate UTR or screenshot hash. */
export async function findDuplicate(
  supabase: SupabaseClient,
  businessId: string,
  fields: { utr?: unknown; screenshot_hash?: unknown },
  excludeId?: string,
): Promise<{ id: string; reason: "utr" | "screenshot" } | null> {
  const checks: Array<{ column: "utr" | "screenshot_hash"; value: unknown; reason: "utr" | "screenshot" }> = [
    { column: "screenshot_hash", value: fields.screenshot_hash, reason: "screenshot" },
    { column: "utr", value: fields.utr, reason: "utr" },
  ];
  for (const check of checks) {
    if (typeof check.value !== "string" || !check.value) continue;
    let q = supabase
      .from("transactions")
      .select("id")
      .eq("business_id", businessId)
      .is("deleted_at", null)
      .eq(check.column, check.value);
    if (excludeId) q = q.neq("id", excludeId);
    const { data } = await q.limit(1).maybeSingle();
    if (data) return { id: (data as { id: string }).id, reason: check.reason };
  }
  return null;
}

export function duplicateMessage(reason: "utr" | "screenshot"): string {
  return reason === "utr"
    ? "This UTR is already recorded."
    : "This screenshot is already recorded.";
}

/**
 * Suggests a category for a payment that has none: payee default, then keyword rules.
 * (The model suggestion is added by the extraction route, which passes its own.)
 */
export async function autoCategory(
  ctx: ApiContext,
  input: { payeeId?: string | null; text?: string | null; modelSuggestion?: string | null },
): Promise<CategorySuggestion> {
  const businessId = ctx.business.id;
  const [categories, rules, payee] = await Promise.all([
    ctx.supabase
      .from("categories")
      .select("id, name, is_active")
      .or(`business_id.is.null,business_id.eq.${businessId}`),
    ctx.supabase.from("category_rules").select("keyword, category_id").eq("business_id", businessId),
    input.payeeId
      ? ctx.supabase
          .from("payees")
          .select("name, default_category_id, is_personal")
          .eq("business_id", businessId)
          .eq("id", input.payeeId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const payeeRow = payee.data as { name: string; default_category_id: string | null; is_personal: boolean } | null;
  return suggestCategory({
    payee: payeeRow,
    text: [input.text, payeeRow?.name].filter(Boolean).join(" "),
    rules: (rules.data ?? []) as Array<{ keyword: string; category_id: string }>,
    modelSuggestion: input.modelSuggestion,
    categories: (categories.data ?? []) as Array<{ id: string; name: string; is_active: boolean }>,
  });
}

/**
 * Default-category learning: once a payment is confirmed with a category, remember it
 * as the payee's default. Skips personal UPI IDs and never overwrites an existing default.
 */
export async function learnPayeeDefault(
  ctx: ApiContext,
  payeeId: string | null,
  categoryId: string | null,
): Promise<void> {
  if (!payeeId || !categoryId) return;
  await ctx.supabase
    .from("payees")
    .update({ default_category_id: categoryId })
    .eq("business_id", ctx.business.id)
    .eq("id", payeeId)
    .eq("is_personal", false)
    .is("default_category_id", null);
}
