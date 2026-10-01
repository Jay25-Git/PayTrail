"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatINR } from "@/lib/money";
import { useSites, useSiteSpend } from "@/lib/hooks/useLookups";
import { useBusiness } from "@/components/providers";
import { SiteForm, type SiteFormValues } from "@/components/SiteForm";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function SitesPage() {
  const { id: businessId, projectLabel, projectLabelPlural } = useBusiness();
  const queryClient = useQueryClient();
  const sites = useSites();
  const spend = useSiteSpend();
  const [adding, setAdding] = useState(false);
  const [showClosed, setShowClosed] = useState(false);

  const create = useMutation({
    mutationFn: async (values: SiteFormValues) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("sites")
        .insert({ business_id: businessId, name: values.name, location: values.location });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sites", businessId] });
      await queryClient.invalidateQueries({ queryKey: ["site_spend", businessId] });
      setAdding(false);
    },
  });

  const spendById = new Map((spend.data ?? []).map((s) => [s.site_id, s]));
  const active = (sites.data ?? []).filter((s) => s.is_active);
  const closed = (sites.data ?? []).filter((s) => !s.is_active);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{projectLabelPlural}</h1>
        {!adding && (
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden /> New {projectLabel.toLowerCase()}
          </Button>
        )}
      </div>

      {adding && (
        <div className="rounded-xl border p-4">
          <SiteForm
            submitLabel={`Create ${projectLabel.toLowerCase()}`}
            onSubmit={(values) => create.mutateAsync(values)}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {sites.isPending && <LoadingRows />}
      {sites.isError && <ErrorState message={sites.error.message} onRetry={() => sites.refetch()} />}

      {sites.isSuccess && active.length === 0 && closed.length === 0 && !adding && (
        <EmptyState
          title={`No ${projectLabelPlural.toLowerCase()} yet`}
          hint={`Create your first ${projectLabel.toLowerCase()} to start tracking spend against it.`}
        >
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden /> New {projectLabel.toLowerCase()}
          </Button>
        </EmptyState>
      )}

      {active.length > 0 && (
        <ul className="space-y-2">
          {active.map((site) => (
            <SiteRow key={site.id} site={site} total={spendById.get(site.id)?.total ?? 0} count={spendById.get(site.id)?.payment_count ?? 0} />
          ))}
        </ul>
      )}

      {closed.length > 0 && (
        <div className="space-y-2">
          <Button variant="ghost" size="sm" onClick={() => setShowClosed((v) => !v)}>
            {showClosed ? "Hide" : "Show"} closed ({closed.length})
          </Button>
          {showClosed && (
            <ul className="space-y-2">
              {closed.map((site) => (
                <SiteRow key={site.id} site={site} total={spendById.get(site.id)?.total ?? 0} count={spendById.get(site.id)?.payment_count ?? 0} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function SiteRow({
  site,
  total,
  count,
}: {
  site: { id: string; name: string; location: string | null; is_active: boolean };
  total: number;
  count: number;
}) {
  return (
    <li>
      <Link
        href={`/sites/${site.id}`}
        className="flex items-center gap-3 rounded-xl border p-4 hover:bg-muted/50"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{site.name}</span>
            {!site.is_active && <Badge variant="secondary">Closed</Badge>}
          </div>
          {site.location && <div className="truncate text-sm text-muted-foreground">{site.location}</div>}
        </div>
        <div className="text-right">
          <div className="font-semibold tabular-nums">{formatINR(total)}</div>
          <div className="text-xs text-muted-foreground">
            {count} {count === 1 ? "payment" : "payments"}
          </div>
        </div>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
