"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBusiness } from "@/components/providers";
import { SiteForm, type SiteFormValues } from "@/components/SiteForm";
import { Ledger } from "@/components/SiteLedger";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Site } from "@/lib/types";

export default function SiteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { id: businessId, projectLabel, projectLabelPlural } = useBusiness();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const site = useQuery({
    queryKey: ["site", businessId, id],
    queryFn: async (): Promise<Site | null> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("sites")
        .select("id, name, location, is_active, created_at")
        .eq("business_id", businessId)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const update = useMutation({
    mutationFn: async (patch: Partial<Pick<Site, "name" | "location" | "is_active">>) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("sites")
        .update(patch)
        .eq("business_id", businessId)
        .eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["site", businessId, id] });
      await queryClient.invalidateQueries({ queryKey: ["sites", businessId] });
    },
  });

  const back = (
    <Link href="/sites" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> {projectLabelPlural}
    </Link>
  );

  if (site.isPending) {
    return (
      <div className="space-y-4">
        {back}
        <LoadingRows rows={2} />
      </div>
    );
  }
  if (site.isError) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={site.error.message} onRetry={() => site.refetch()} />
      </div>
    );
  }
  if (!site.data) {
    return (
      <div className="space-y-4">
        {back}
        <EmptyState title={`${projectLabel} not found`} hint="It may have been removed, or belongs to another business." />
      </div>
    );
  }

  const data = site.data;

  async function toggleActive() {
    setActionError(null);
    try {
      await update.mutateAsync({ is_active: !data.is_active });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update.");
    }
  }

  return (
    <div className="space-y-5">
      {back}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-xl font-semibold">{data.name}</h1>
            {!data.is_active && <Badge variant="secondary">Closed</Badge>}
          </div>
          {data.location && <p className="text-sm text-muted-foreground">{data.location}</p>}
        </div>
      </div>

      {editing ? (
        <div className="rounded-xl border p-4">
          <SiteForm
            initial={{ name: data.name, location: data.location }}
            submitLabel="Save changes"
            onSubmit={async (values: SiteFormValues) => {
              await update.mutateAsync(values);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant={data.is_active ? "destructive" : "default"} onClick={toggleActive} disabled={update.isPending}>
            {data.is_active ? `Close ${projectLabel.toLowerCase()}` : `Reopen ${projectLabel.toLowerCase()}`}
          </Button>
        </div>
      )}

      {actionError && (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      )}
      {data.is_active && !editing && (
        <p className="text-xs text-muted-foreground">
          Closing a {projectLabel.toLowerCase()} hides it from the Add form. Its payments stay in your records.
        </p>
      )}

      <Ledger site={id} />
    </div>
  );
}
