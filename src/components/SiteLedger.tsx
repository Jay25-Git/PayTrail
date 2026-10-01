"use client";

import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { formatINR } from "@/lib/money";
import { TYPE_LABEL, TRANSACTION_TYPES, type ApiError, type LedgerResponse } from "@/lib/types";
import { useBusiness } from "@/components/providers";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Skeleton } from "@/components/ui/skeleton";

type LedgerProps = { site: string; payee?: never } | { payee: string; site?: never };

/**
 * Ledger for one site (project) or one person: advances vs direct vs reimbursements,
 * a category split, and every counted payment. Used by sites/[id] and people/[id].
 */
export function Ledger(props: LedgerProps) {
  const { id: businessId } = useBusiness();
  const param = props.site ? `site=${props.site}` : `payee=${props.payee}`;

  const ledger = useQuery({
    queryKey: ["transactions", businessId, "ledger", param],
    queryFn: async (): Promise<LedgerResponse> => {
      const res = await fetch(`/api/ledger?${param}`);
      const body = (await res.json().catch(() => null)) as (LedgerResponse & ApiError) | null;
      if (!res.ok || !body) throw new Error(body?.error ?? "Could not load the ledger");
      return body;
    },
  });

  if (ledger.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <LoadingRows rows={3} />
      </div>
    );
  }
  if (ledger.isError) return <ErrorState message={ledger.error.message} onRetry={() => ledger.refetch()} />;

  const data = ledger.data;
  if (data.count === 0) {
    return <EmptyState title="No payments yet" hint="Paid and verified payments will show up here." />;
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border p-4">
        <div className="text-sm text-muted-foreground">Total (paid and verified)</div>
        <div className="mt-1 text-3xl font-semibold tabular-nums">{formatINR(data.total)}</div>
        <div className="mt-1 text-sm text-muted-foreground">
          {data.count} {data.count === 1 ? "payment" : "payments"}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {TRANSACTION_TYPES.map((type) => (
            <div key={type} className="rounded-lg bg-muted/60 p-2">
              <div className="text-[11px] text-muted-foreground">{TYPE_LABEL[type]}</div>
              <div className="text-sm font-semibold tabular-nums">{formatINR(data.byType[type].total)}</div>
              <div className="text-[11px] text-muted-foreground">{data.byType[type].count}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <a
            href={`/api/reports/export?${param}&format=xlsx`}
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium hover:bg-muted"
          >
            <Download className="size-4" aria-hidden /> Excel
          </a>
          <a
            href={`/api/reports/export?${param}&format=pdf`}
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium hover:bg-muted"
          >
            <Download className="size-4" aria-hidden /> PDF
          </a>
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">By category</h2>
        <ul className="divide-y rounded-xl border">
          {data.byCategory.map((c) => (
            <li key={c.name} className="flex items-center justify-between px-4 py-2 text-sm">
              <span>
                {c.name} <span className="text-muted-foreground">({c.count})</span>
              </span>
              <span className="font-medium tabular-nums">{formatINR(c.total)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Payments</h2>
        <ul className="space-y-2">
          {data.items.map((tx) => (
            <TransactionCard key={tx.id} tx={tx} />
          ))}
        </ul>
        {data.truncated && (
          <p className="text-xs text-muted-foreground">
            Showing the latest {data.items.length}. Use the Excel or PDF export for the full list.
          </p>
        )}
      </section>
    </div>
  );
}
