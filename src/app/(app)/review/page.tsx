"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { suggestCategory, type CategorySource } from "@/lib/categorize";
import { formatIST } from "@/lib/date";
import { formatINR } from "@/lib/money";
import { useCategories, useCategoryRules, usePayees } from "@/lib/hooks/useLookups";
import type { ApiError, Category, CategoryRule, Payee, Transaction, TransactionListResponse } from "@/lib/types";
import { useBusiness } from "@/components/providers";
import { NativeSelect } from "@/components/NativeSelect";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { TypeBadge } from "@/components/TransactionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const SOURCE_LABEL: Record<Exclude<CategorySource, null>, string> = {
  payee_default: "Suggested from this person's usual category",
  keyword_rule: "Suggested by a keyword rule",
  model: "Suggested from the screenshot",
};

export default function ReviewPage() {
  const { id: businessId } = useBusiness();
  const categories = useCategories();
  const rules = useCategoryRules();
  const payees = usePayees();

  const queue = useQuery({
    queryKey: ["transactions", businessId, "review"],
    queryFn: async (): Promise<TransactionListResponse> => {
      const res = await fetch("/api/transactions?needs_review=true");
      const body = (await res.json().catch(() => null)) as (TransactionListResponse & ApiError) | null;
      if (!res.ok || !body) throw new Error(body?.error ?? "Could not load the review queue");
      return body;
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Needs review</h1>
        <p className="text-sm text-muted-foreground">
          Check the category and tap Confirm. Confirming also teaches PayTrail this person&apos;s usual category.
        </p>
      </div>

      {(categories.isError || rules.isError || payees.isError) && (
        <ErrorState
          message="Could not load categories or people, so suggestions are unavailable."
          onRetry={() => {
            void categories.refetch();
            void rules.refetch();
            void payees.refetch();
          }}
        />
      )}

      {queue.isPending && <LoadingRows rows={3} />}
      {queue.isError && <ErrorState message={queue.error.message} onRetry={() => queue.refetch()} />}

      {queue.isSuccess && queue.data.items.length === 0 && (
        <EmptyState title="All caught up" hint="Payments that need a second look will appear here." />
      )}

      {queue.isSuccess && queue.data.count > 0 && (
        <p className="text-sm text-muted-foreground">
          {queue.data.count} waiting
        </p>
      )}

      {queue.isSuccess && (
        <ul className="space-y-3">
          {queue.data.items.map((tx) => (
            <ReviewRow
              key={tx.id}
              tx={tx}
              categories={categories.data ?? []}
              rules={rules.data ?? []}
              payees={payees.data ?? []}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ReviewRow({
  tx,
  categories,
  rules,
  payees,
}: {
  tx: Transaction;
  categories: Category[];
  rules: CategoryRule[];
  payees: Payee[];
}) {
  const { id: businessId } = useBusiness();
  const queryClient = useQueryClient();

  const payee = payees.find((p) => p.id === tx.payee_id) ?? null;
  const suggestion = tx.category_id
    ? { categoryId: tx.category_id, source: null as CategorySource }
    : suggestCategory({
        payee,
        text: [tx.note, tx.payee?.name].filter(Boolean).join(" "),
        rules,
        categories,
      });

  // null until the person picks something else; falls back to the existing or suggested category
  const [picked, setPicked] = useState<string | null>(null);
  const categoryId = picked ?? suggestion.categoryId ?? "";
  const [error, setError] = useState<string | null>(null);

  const confirm = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/transactions/${tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category_id: categoryId, needs_review: false }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as ApiError | null;
        throw new Error(body?.error ?? "Could not confirm. Try again.");
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["transactions", businessId] });
      await queryClient.invalidateQueries({ queryKey: ["payees", businessId] });
    },
    onError: (err: Error) => setError(err.message),
  });

  const counts = tx.status === "paid" || tx.status === "verified";
  const hint = !tx.category_id && !picked && suggestion.source ? SOURCE_LABEL[suggestion.source] : null;

  return (
    <li className="space-y-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/transactions/${tx.id}`} className="block truncate font-medium hover:underline">
            {tx.payee?.name ?? "Unknown payee"}
          </Link>
          <div className="truncate text-xs text-muted-foreground">
            {[tx.site?.name, formatIST(tx.paid_at)].filter(Boolean).join(" · ")}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {!tx.has_proof && <Badge variant="outline">No proof</Badge>}
            <TypeBadge type={tx.type} />
          </div>
        </div>
        <div className="text-lg font-semibold tabular-nums">{formatINR(tx.amount)}</div>
      </div>

      {!counts && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          This payment is {tx.status}, so it is not included in totals.
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <NativeSelect
          aria-label="Category"
          value={categoryId}
          onChange={(e) => {
            setPicked(e.target.value);
            setError(null);
          }}
          disabled={confirm.isPending}
          className={categoryId ? "" : "border-red-400"}
        >
          <option value="">Choose a category</option>
          {categories
            .filter((c) => c.is_active || c.id === tx.category_id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </NativeSelect>
        <Button
          className="h-10 sm:w-36"
          disabled={!categoryId || confirm.isPending}
          onClick={() => {
            setError(null);
            confirm.mutate();
          }}
        >
          <CheckCircle2 aria-hidden /> {confirm.isPending ? "Confirming..." : "Confirm"}
        </Button>
      </div>

      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
