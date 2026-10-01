"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { usePayees } from "@/lib/hooks/useLookups";
import { Ledger } from "@/components/SiteLedger";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Badge } from "@/components/ui/badge";

export default function PersonLedgerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const payees = usePayees();

  const back = (
    <Link href="/people" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> People
    </Link>
  );

  if (payees.isPending) {
    return (
      <div className="space-y-4">
        {back}
        <LoadingRows rows={2} />
      </div>
    );
  }
  if (payees.isError) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={payees.error.message} onRetry={() => payees.refetch()} />
      </div>
    );
  }

  const person = payees.data.find((p) => p.id === id);
  if (!person) {
    return (
      <div className="space-y-4">
        {back}
        <EmptyState title="Person not found" hint="They may belong to another business." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {back}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="truncate text-xl font-semibold">{person.name}</h1>
          {person.is_personal && <Badge variant="secondary">Personal</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">
          {[person.upi_id, person.phone].filter(Boolean).join(" · ") || "No contact details"}
        </p>
      </div>
      <Ledger payee={id} />
    </div>
  );
}
