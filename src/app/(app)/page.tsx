"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { monthTitle } from "@/lib/date";
import { formatINR } from "@/lib/money";
import type { ApiError, StatsResponse } from "@/lib/types";
import { useBusiness } from "@/components/providers";
import { StatCard } from "@/components/StatCard";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Button } from "@/components/ui/button";

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function changeText(changePct: number | null): string {
  if (changePct === null) return "No spend last month to compare";
  if (changePct === 0) return "Same as this month so far";
  return `This month is ${Math.abs(changePct)}% ${changePct > 0 ? "higher" : "lower"} so far`;
}

export default function DashboardPage() {
  const { id: businessId, name, projectLabel } = useBusiness();

  const stats = useQuery({
    queryKey: ["transactions", businessId, "stats"],
    queryFn: async (): Promise<StatsResponse> => {
      const res = await fetch("/api/stats");
      const body = (await res.json().catch(() => null)) as (StatsResponse & ApiError) | null;
      if (!res.ok || !body) throw new Error(body?.error ?? "Could not load the dashboard");
      return body;
    },
    refetchOnMount: "always",
  });

  const data = stats.data;
  const loading = stats.isPending;

  const monthExtras = data
    ? [
        data.month.advances > 0 ? `incl. ${formatINR(data.month.advances)} advances` : null,
        data.month.reimbursements > 0 ? `${formatINR(data.month.reimbursements)} reimbursements` : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="truncate text-xl font-semibold">{name}</h1>
        <Link href="/add" className="hidden sm:block">
          <Button>
            <Plus aria-hidden /> Add payment
          </Button>
        </Link>
      </div>

      {stats.isError && <ErrorState message={stats.error.message} onRetry={() => stats.refetch()} />}

      {!stats.isError && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <StatCard
            label="Today"
            value={formatINR(data?.today.total)}
            detail={data ? plural(data.today.count, "payment") : undefined}
            loading={loading}
          />
          <StatCard
            label={data ? `This month (${monthTitle(data.month.month)})` : "This month"}
            value={formatINR(data?.month.total)}
            detail={data ? [plural(data.month.count, "payment"), ...monthExtras].join(" · ") : undefined}
            href="/daily"
            loading={loading}
          />
          <StatCard
            label={data ? `Last month (${monthTitle(data.lastMonth.month)})` : "Last month"}
            value={formatINR(data?.lastMonth.total)}
            detail={data ? changeText(data.lastMonth.changePct) : undefined}
            loading={loading}
          />
          <StatCard
            label="Daily average"
            value={formatINR(data?.month.dailyAverage)}
            detail="This month, per day so far"
            loading={loading}
          />
          <StatCard
            label="Top category"
            value={data?.topCategory?.name ?? "None yet"}
            detail={data?.topCategory ? `${formatINR(data.topCategory.total)} this month` : "This month"}
            loading={loading}
          />
          <StatCard
            label={`Top ${projectLabel.toLowerCase()}`}
            value={data?.topSite?.name ?? "None yet"}
            detail={data?.topSite ? `${formatINR(data.topSite.total)} this month` : "This month"}
            href={data?.topSite ? undefined : "/sites"}
            loading={loading}
          />
          <div className="col-span-2 md:col-span-3">
            <StatCard
              label="Needs review"
              value={String(data?.needsReview ?? 0)}
              detail={data && data.needsReview > 0 ? "Tap to check and confirm" : "Nothing waiting"}
              href="/review"
              tone={data && data.needsReview > 0 ? "warning" : "default"}
              loading={loading}
            />
          </div>
        </div>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Recent payments</h2>
          <Link href="/transactions" className="text-sm text-muted-foreground underline underline-offset-4">
            View all
          </Link>
        </div>

        {loading && <LoadingRows rows={4} />}

        {data && data.recent.length === 0 && (
          <EmptyState title="No payments yet" hint="Record your first payment to see totals here.">
            <Link href="/add">
              <Button>
                <Plus aria-hidden /> Add payment
              </Button>
            </Link>
          </EmptyState>
        )}

        {data && data.recent.length > 0 && (
          <ul className="space-y-2">
            {data.recent.map((tx) => (
              <TransactionCard key={tx.id} tx={tx} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
