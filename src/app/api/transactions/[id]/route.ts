import { NextResponse } from "next/server";
import { z } from "zod";
import { categoryUsable, isForeignKeyViolation, isUniqueViolation, jsonError, requireContext } from "@/lib/api";
import { transactionUpdateSchema } from "@/lib/schemas";
import {
  TRANSACTION_COLUMNS,
  duplicateMessage,
  findDuplicate,
  learnPayeeDefault,
  toDbFields,
  toTransaction,
} from "@/lib/transactions";

type Params = { params: Promise<{ id: string }> };

const idSchema = z.uuid();

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return jsonError("Payment not found", 404);

  const { data, error } = await supabase
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("business_id", business.id)
    .eq("id", id.data)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) return jsonError("Could not load payment", 500);
  if (!data) return jsonError("Payment not found", 404);
  return NextResponse.json({ item: toTransaction(data) });
}

export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return jsonError("Payment not found", 404);

  const parsed = transactionUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const fields = toDbFields(parsed.data);
  if (Object.keys(fields).length === 0) return jsonError("Nothing to update", 400);

  if (typeof fields.category_id === "string" && !(await categoryUsable(auth.ctx, fields.category_id))) {
    return jsonError("Unknown category", 400);
  }
  if (typeof fields.screenshot_path === "string") {
    if (!fields.screenshot_path.startsWith(`${business.id}/`)) {
      return jsonError("Invalid screenshot path", 400);
    }
    fields.has_proof = true;
  }

  // Review flag. Confirming (needs_review: false) requires a category; any other human edit
  // re-evaluates it, so filling in the category clears the flag.
  const { data: current } = await supabase
    .from("transactions")
    .select("category_id")
    .eq("business_id", business.id)
    .eq("id", id.data)
    .is("deleted_at", null)
    .maybeSingle();
  if (!current) return jsonError("Payment not found", 404);
  const finalCategory =
    fields.category_id !== undefined
      ? (fields.category_id as string | null)
      : (current as { category_id: string | null }).category_id;
  if (fields.needs_review === false && !finalCategory) {
    return jsonError("Choose a category before confirming", 400);
  }
  // Only an edit that includes the category counts as a human review; attaching a
  // screenshot, for example, leaves the flag alone.
  if (fields.needs_review === undefined && fields.category_id !== undefined) {
    fields.needs_review = !finalCategory;
  }

  const duplicate = await findDuplicate(supabase, business.id, fields, id.data);
  if (duplicate) {
    return jsonError(duplicateMessage(duplicate.reason), 409, { existingId: duplicate.id });
  }

  const { data, error } = await supabase
    .from("transactions")
    .update(fields)
    .eq("business_id", business.id)
    .eq("id", id.data)
    .is("deleted_at", null)
    .select(TRANSACTION_COLUMNS)
    .maybeSingle();

  if (isUniqueViolation(error)) return jsonError("Duplicate payment", 409);
  if (isForeignKeyViolation(error)) return jsonError("Unknown site or person", 400);
  if (error) return jsonError("Could not update payment", 500);
  if (!data) return jsonError("Payment not found", 404);
  const item = toTransaction(data);
  // Confirmed with a category: remember it as the payee's default (skips personal UPI IDs)
  if (!item.needs_review) await learnPayeeDefault(auth.ctx, item.payee_id, item.category_id);
  return NextResponse.json({ item });
}

/** Soft delete only. The audit trigger records who removed it and the old values. */
export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return jsonError("Payment not found", 404);

  const { data, error } = await supabase
    .from("transactions")
    .update({ deleted_at: new Date().toISOString() })
    .eq("business_id", business.id)
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) return jsonError("Could not delete payment", 500);
  if (!data) return jsonError("Payment not found", 404);
  return NextResponse.json({ ok: true });
}
