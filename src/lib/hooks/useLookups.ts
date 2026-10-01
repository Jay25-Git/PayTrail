"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useBusiness } from "@/components/providers";
import type { Category, CategoryRule, Payee, Site, SiteSpend } from "@/lib/types";

/** Every query is filtered by the active business id, in addition to RLS. */

export function useSites() {
  const { id: businessId } = useBusiness();
  return useQuery({
    queryKey: ["sites", businessId],
    queryFn: async (): Promise<Site[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("sites")
        .select("id, name, location, is_active, created_at")
        .eq("business_id", businessId)
        .order("name");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export function useSiteSpend() {
  const { id: businessId } = useBusiness();
  return useQuery({
    queryKey: ["site_spend", businessId],
    queryFn: async (): Promise<SiteSpend[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("site_spend")
        .select("site_id, total, payment_count")
        .eq("business_id", businessId);
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => ({
        site_id: r.site_id as string,
        total: Number(r.total ?? 0),
        payment_count: Number(r.payment_count ?? 0),
      }));
    },
  });
}

/** Global starter categories (business_id null) plus the business's own. */
export function useCategories() {
  const { id: businessId } = useBusiness();
  return useQuery({
    queryKey: ["categories", businessId],
    queryFn: async (): Promise<Category[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("categories")
        .select("id, business_id, name, is_active, sort_order")
        .or(`business_id.is.null,business_id.eq.${businessId}`)
        .order("sort_order")
        .order("name");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export function useCategoryRules() {
  const { id: businessId } = useBusiness();
  return useQuery({
    queryKey: ["category_rules", businessId],
    queryFn: async (): Promise<CategoryRule[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("category_rules")
        .select("id, keyword, category_id")
        .eq("business_id", businessId)
        .order("keyword");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export function usePayees() {
  const { id: businessId } = useBusiness();
  return useQuery({
    queryKey: ["payees", businessId],
    queryFn: async (): Promise<Payee[]> => {
      const res = await fetch("/api/payees");
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Could not load people");
      }
      return ((await res.json()) as { items: Payee[] }).items;
    },
  });
}
