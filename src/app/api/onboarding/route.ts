import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_BUSINESS_COOKIE, getActiveBusiness } from "@/lib/business";

const bodySchema = z.object({
  name: z.string().trim().min(1, "Business name is required").max(120),
  projectLabel: z.string().trim().min(1).max(40).default("Project"),
});

/** First login: create a business plus the caller's admin membership. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  // Idempotent: a user who already has a business does not get a second one here.
  const existing = await getActiveBusiness();
  if (existing) {
    return NextResponse.json({ businessId: existing.id, created: false });
  }

  const { data: businessId, error } = await supabase.rpc("create_business", {
    p_name: parsed.data.name,
    p_project_label: parsed.data.projectLabel,
  });
  if (error || !businessId) {
    return NextResponse.json(
      { error: "Could not create business" },
      { status: 500 },
    );
  }

  const response = NextResponse.json(
    { businessId, created: true },
    { status: 201 },
  );
  response.cookies.set(ACTIVE_BUSINESS_COOKIE, String(businessId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return response;
}
