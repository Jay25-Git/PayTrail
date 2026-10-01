import { NextResponse } from "next/server";
import { categoryUsable, isForeignKeyViolation, isUniqueViolation, jsonError, requireContext } from "@/lib/api";
import { needsReview } from "@/lib/categorize";
import { transactionCreateSchema, transactionListQuerySchema } from "@/lib/schemas";
import {
  TRANSACTION_COLUMNS,
  autoCategory,
  duplicateMessage,
  filteredTransactions,
  findDuplicate,
  learnPayeeDefault,
  sumFiltered,
  toDbFields,
  toTransaction,
} from "@/lib/transactions";

const PAGE_SIZE = 30;

export async function GET(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const raw: Record<string, string> = {};
  for (const [key, value] of new URL(request.url).searchParams) {
    if (value) raw[key] = value;
  }
  const parsed = transactionListQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid filters", 400);
  }
  const { page, ...filters } = parsed.data;

  const offset = (page - 1) * PAGE_SIZE;
  const list = await filteredTransactions(supabase, business.id, filters, TRANSACTION_COLUMNS, {
    count: "exact",
  })
    .order("paid_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);
  if (list.error) return jsonError("Could not load payments", 500);

  let total: number;
  try {
    total = await sumFiltered(supabase, business.id, filters);
  } catch {
    return jsonError("Could not total payments", 500);
  }

  return NextResponse.json({
    items: (list.data ?? []).map(toTransaction),
    count: list.count ?? 0,
    total,
    page,
    pageSize: PAGE_SIZE,
  });
}

export async function POST(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const parsed = transactionCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const fields = toDbFields(parsed.data);

  if (typeof fields.category_id === "string" && !(await categoryUsable(auth.ctx, fields.category_id))) {
    return jsonError("Unknown category", 400);
  }
  if (typeof fields.screenshot_path === "string" && !fields.screenshot_path.startsWith(`${business.id}/`)) {
    return jsonError("Invalid screenshot path", 400);
  }
  if (fields.screenshot_path) fields.has_proof = true;

  // Smart categories: with no category chosen, suggest one (payee default, then keyword rules).
  // A suggestion is not a human decision, so such rows go to the review queue.
  let autoSuggested = false;
  if (!fields.category_id) {
    const suggestion = await autoCategory(auth.ctx, {
      payeeId: (fields.payee_id as string | null | undefined) ?? null,
      text: (fields.note as string | null | undefined) ?? null,
    });
    if (suggestion.categoryId) {
      fields.category_id = suggestion.categoryId;
      autoSuggested = true;
    }
  }
  fields.needs_review =
    parsed.data.needs_review === true ||
    needsReview({
      amount: fields.amount as string,
      paidAt: fields.paid_at as string,
      categoryId: (fields.category_id as string | null | undefined) ?? null,
      autoSuggested,
    });

  const duplicate = await findDuplicate(supabase, business.id, fields);
  if (duplicate) {
    return jsonError(duplicateMessage(duplicate.reason), 409, { existingId: duplicate.id });
  }

  const { data, error } = await supabase
    .from("transactions")
    .insert({ ...fields, business_id: business.id, created_by: business.userId })
    .select(TRANSACTION_COLUMNS)
    .single();

  if (isUniqueViolation(error)) {
    // Lost a race with a concurrent insert of the same UTR or file.
    const again = await findDuplicate(supabase, business.id, fields);
    return jsonError(again ? duplicateMessage(again.reason) : "Duplicate payment", 409, {
      existingId: again?.id,
    });
  }
  if (isForeignKeyViolation(error)) return jsonError("Unknown site or person", 400);
  if (error || !data) return jsonError("Could not save payment", 500);

  const item = toTransaction(data);
  if (!item.needs_review) await learnPayeeDefault(auth.ctx, item.payee_id, item.category_id);
  return NextResponse.json({ item }, { status: 201 });
}
