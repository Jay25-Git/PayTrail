"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { formatINR } from "@/lib/money";
import { usePayees } from "@/lib/hooks/useLookups";
import { useBusiness } from "@/components/providers";
import { PayeeForm, type PayeeFormValues } from "@/components/PayeeForm";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Payee } from "@/lib/types";

async function sendJson(method: "POST" | "PATCH", body: unknown) {
  const res = await fetch("/api/payees", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Could not save. Try again.");
  }
}

export default function PeoplePage() {
  const { id: businessId } = useBusiness();
  const queryClient = useQueryClient();
  const payees = usePayees();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const save = useMutation({
    mutationFn: ({ id, values }: { id?: string; values: PayeeFormValues }) =>
      id ? sendJson("PATCH", { id, ...values }) : sendJson("POST", values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["payees", businessId] });
      setAdding(false);
      setEditingId(null);
    },
  });

  const term = search.trim().toLowerCase();
  const visible = (payees.data ?? []).filter(
    (p) => !term || p.name.toLowerCase().includes(term) || (p.upi_id ?? "").toLowerCase().includes(term),
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">People</h1>
        {!adding && (
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden /> New person
          </Button>
        )}
      </div>

      {adding && (
        <div className="rounded-xl border p-4">
          <PayeeForm
            submitLabel="Add person"
            onSubmit={(values) => save.mutateAsync({ values })}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {(payees.data?.length ?? 0) > 5 && (
        <Input
          className="h-10"
          type="search"
          placeholder="Search by name or UPI ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search people"
        />
      )}

      {payees.isPending && <LoadingRows />}
      {payees.isError && <ErrorState message={payees.error.message} onRetry={() => payees.refetch()} />}

      {payees.isSuccess && payees.data.length === 0 && !adding && (
        <EmptyState title="No people yet" hint="Workers, vendors and drivers you pay will appear here. You can also add them while recording a payment.">
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden /> New person
          </Button>
        </EmptyState>
      )}

      {payees.isSuccess && payees.data.length > 0 && visible.length === 0 && (
        <p className="text-sm text-muted-foreground">No one matches &quot;{search}&quot;.</p>
      )}

      <ul className="space-y-2">
        {visible.map((p) => (
          <li key={p.id} className="rounded-xl border p-4">
            {editingId === p.id ? (
              <PayeeForm
                initial={{
                  name: p.name,
                  upi_id: p.upi_id,
                  phone: p.phone,
                  default_category_id: p.default_category_id,
                  is_personal: p.is_personal,
                }}
                submitLabel="Save changes"
                onSubmit={(values) => save.mutateAsync({ id: p.id, values })}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <PayeeRow payee={p} onEdit={() => setEditingId(p.id)} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PayeeRow({ payee, onEdit }: { payee: Payee; onEdit: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link href={`/people/${payee.id}`} className="truncate font-medium hover:underline">
            {payee.name}
          </Link>
          {payee.is_personal && <Badge variant="secondary">Personal</Badge>}
        </div>
        <div className="truncate text-sm text-muted-foreground">
          {[payee.upi_id, payee.phone].filter(Boolean).join(" · ") || "No contact details"}
        </div>
      </div>
      <div className="text-right">
        <div className="font-semibold tabular-nums">{formatINR(payee.total)}</div>
        <div className="text-xs text-muted-foreground">
          {payee.payment_count} {payee.payment_count === 1 ? "payment" : "payments"}
        </div>
      </div>
      <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${payee.name}`}>
        <Pencil aria-hidden />
      </Button>
    </div>
  );
}
