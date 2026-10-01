import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_BUSINESS_COOKIE = "active_business";

export type ActiveBusiness = {
  id: string;
  name: string;
  projectLabel: string;
  role: "admin" | "member" | "worker";
  userId: string;
};

/**
 * Resolves the active business for the current session.
 * Uses the `active_business` cookie when it matches one of the user's
 * memberships, otherwise the oldest membership. Returns null when the user
 * is signed out or has not been onboarded yet.
 */
export async function getActiveBusiness(): Promise<ActiveBusiness | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("business_members")
    .select("role, created_at, businesses(id, name, project_label)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (error || !data || data.length === 0) return null;

  const memberships = data.flatMap((row) => {
    const b = Array.isArray(row.businesses) ? row.businesses[0] : row.businesses;
    return b ? [{ role: row.role as ActiveBusiness["role"], business: b }] : [];
  });
  if (memberships.length === 0) return null;

  const preferred = (await cookies()).get(ACTIVE_BUSINESS_COOKIE)?.value;
  const chosen =
    memberships.find((m) => m.business.id === preferred) ?? memberships[0];

  return {
    id: chosen.business.id,
    name: chosen.business.name,
    projectLabel: chosen.business.project_label,
    role: chosen.role,
    userId: user.id,
  };
}
