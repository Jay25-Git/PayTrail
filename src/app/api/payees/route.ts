import { NextResponse } from "next/server";
import { categoryUsable, isUniqueViolation, jsonError, requireContext } from "@/lib/api";
import { payeeCreateSchema, payeeUpdateSchema } from "@/lib/schemas";

const PAYEE_COLUMNS = "id, name, upi_id, phone, default_category_id, is_personal";

function normalizeUpi(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const v = value?.trim().toLowerCase();
  return v ? v : null;
}

function emptyToNull(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const v = value?.trim();
  return v ? v : null;
}

export async function GET(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const q = new URL(request.url).searchParams.get("q")?.trim();

  let query = supabase
    .from("payees")
    .select(PAYEE_COLUMNS)
    .eq("business_id", business.id)
    .order("name")
    .limit(1000);
  if (q) query = query.ilike("name", `%${q.replace(/[%_]/g, "")}%`);

  const [payees, totals] = await Promise.all([
    query,
    supabase
      .from("payee_totals")
      .select("payee_id, total, payment_count")
      .eq("business_id", business.id),
  ]);
  if (payees.error || totals.error) {
    return jsonError("Could not load people", 500);
  }

  const totalById = new Map(
    (totals.data ?? []).map((t) => [
      t.payee_id as string,
      { total: Number(t.total ?? 0), count: Number(t.payment_count ?? 0) },
    ]),
  );
  const items = (payees.data ?? []).map((p) => ({
    ...p,
    total: totalById.get(p.id)?.total ?? 0,
    payment_count: totalById.get(p.id)?.count ?? 0,
  }));
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const parsed = payeeCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const input = parsed.data;

  // Personal UPI IDs never carry a default category.
  const defaultCategory = input.is_personal ? null : (input.default_category_id ?? null);
  if (defaultCategory && !(await categoryUsable(auth.ctx, defaultCategory))) {
    return jsonError("Unknown category", 400);
  }

  const { data, error } = await supabase
    .from("payees")
    .insert({
      business_id: business.id,
      name: input.name,
      upi_id: normalizeUpi(input.upi_id) ?? null,
      phone: emptyToNull(input.phone) ?? null,
      default_category_id: defaultCategory,
      is_personal: input.is_personal,
    })
    .select(PAYEE_COLUMNS)
    .single();

  if (isUniqueViolation(error)) {
    return jsonError("Someone with this UPI ID already exists", 409);
  }
  if (error || !data) return jsonError("Could not save person", 500);
  return NextResponse.json({ item: { ...data, total: 0, payment_count: 0 } }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireContext();
  if (!auth.ok) return auth.response;
  const { supabase, business } = auth.ctx;

  const parsed = payeeUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }
  const { id, ...fields } = parsed.data;

  const patch: Record<string, unknown> = {};
  if (fields.name !== undefined) patch.name = fields.name;
  if (fields.upi_id !== undefined) patch.upi_id = normalizeUpi(fields.upi_id);
  if (fields.phone !== undefined) patch.phone = emptyToNull(fields.phone);
  if (fields.is_personal !== undefined) patch.is_personal = fields.is_personal;
  if (fields.default_category_id !== undefined) {
    const cat = fields.default_category_id;
    if (cat && !(await categoryUsable(auth.ctx, cat))) {
      return jsonError("Unknown category", 400);
    }
    patch.default_category_id = cat ?? null;
  }
  if (fields.is_personal === true) patch.default_category_id = null;

  if (Object.keys(patch).length === 0) return jsonError("Nothing to update", 400);

  const { data, error } = await supabase
    .from("payees")
    .update(patch)
    .eq("business_id", business.id)
    .eq("id", id)
    .select(PAYEE_COLUMNS)
    .maybeSingle();

  if (isUniqueViolation(error)) {
    return jsonError("Someone with this UPI ID already exists", 409);
  }
  if (error) return jsonError("Could not update person", 500);
  if (!data) return jsonError("Person not found", 404);
  return NextResponse.json({ item: data });
}
