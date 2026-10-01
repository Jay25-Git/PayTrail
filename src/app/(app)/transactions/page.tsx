"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { formatINR } from "@/lib/money";
import { useBusiness } from "@/components/providers";
import { EMPTY_FILTERS, Filters, type TransactionFilterValues } from "@/components/Filters";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Button } from "@/components/ui/button";
import type { ApiError, TransactionListResponse } from "@/lib/types";

const KEYS = Object.keys(EMPTY_FILTERS) as Array<keyof TransactionFilterValues>;

function TransactionsView() {
  const { id: businessId } = useBusiness();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = KEYS.reduce<TransactionFilterValues>(
    (acc, key) => ({ ...acc, [key]: searchParams.get(key) ?? "" }),
    { ...EMPTY_FILTERS },
  );
  const filterString = KEYS.filter((k) => filters[k])
    .map((k) => `${k}=${encodeURIComponent(filters[k])}`)
    .join("&");

  function setFilters(next: TransactionFilterValues) {
    const qs = KEYS.filter((k) => next[k])
      .map((k) => `${k}=${encodeURIComponent(next[k])}`)
      .join("&");
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  const query = useInfiniteQuery({
    queryKey: ["transactions", businessId, "list", filterString],
    initialPageParam: 1,
    queryFn: async ({ pageParam }): Promise<TransactionListResponse> => {
      const res = await fetch(`/api/transactions?${filterString}${filterString ? "&" : ""}page=${pageParam}`);
      const body = (await res.json().catch(() => null)) as (TransactionListResponse & ApiError) | null;
      if (!res.ok || !body) throw new Error(body?.error ?? "Could not load payments");
      return body;
    },
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.count ? pages.length + 1 : undefined;
    },
  });

  const first = query.data?.pages[0];
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Payments</h1>
        <Link href="/add">
          <Button>
            <Plus aria-hidden /> Add
          </Button>
        </Link>
      </div>

      <Filters value={filters} onChange={setFilters} />

      {first && (
        <div className="flex items-baseline justify-between rounded-xl bg-muted/60 px-4 py-3">
          <div>
            <div className="text-xs text-muted-foreground">Total (paid and verified)</div>
            <div className="text-2xl font-semibold tabular-nums">{formatINR(first.total)}</div>
          </div>
          <div className="text-sm text-muted-foreground">
            {first.count} {first.count === 1 ? "payment" : "payments"}
          </div>
        </div>
      )}

      {query.isPending && <LoadingRows rows={5} />}
      {query.isError && <ErrorState message={query.error.message} onRetry={() => query.refetch()} />}

      {query.isSuccess && items.length === 0 && (
        <EmptyState
          title={filterString ? "No payments match these filters" : "No payments yet"}
          hint={filterString ? "Try clearing a filter." : "Record your first payment to see it here."}
        >
          {filterString ? (
            <Button variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </Button>
          ) : (
            <Link href="/add">
              <Button>
                <Plus aria-hidden /> Add payment
              </Button>
            </Link>
          )}
        </EmptyState>
      )}

      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((tx) => (
            <TransactionCard key={tx.id} tx={tx} />
          ))}
        </ul>
      )}

      {query.hasNextPage && (
        <Button variant="outline" className="w-full" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
          {query.isFetchingNextPage ? "Loading..." : "Load more"}
        </Button>
      )}
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={<LoadingRows rows={5} />}>
      <TransactionsView />
    </Suspense>
  );
}
