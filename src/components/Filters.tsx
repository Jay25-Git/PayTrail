"use client";

import { X } from "lucide-react";
import { useCategories, usePayees, useSites } from "@/lib/hooks/useLookups";
import { TRANSACTION_STATUSES } from "@/lib/types";
import { useBusiness } from "@/components/providers";
import { NativeSelect } from "@/components/NativeSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type TransactionFilterValues = {
  site: string;
  payee: string;
  category: string;
  status: string;
  from: string;
  to: string;
};

export const EMPTY_FILTERS: TransactionFilterValues = {
  site: "",
  payee: "",
  category: "",
  status: "",
  from: "",
  to: "",
};

type Props = {
  value: TransactionFilterValues;
  onChange: (next: TransactionFilterValues) => void;
};

export function Filters({ value, onChange }: Props) {
  const { projectLabel } = useBusiness();
  const sites = useSites();
  const payees = usePayees();
  const categories = useCategories();

  const set = (key: keyof TransactionFilterValues) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    onChange({ ...value, [key]: e.target.value });
  const active = Object.values(value).some(Boolean);

  return (
    <div className="space-y-3 rounded-xl border p-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="f-site">{projectLabel}</Label>
          <NativeSelect id="f-site" value={value.site} onChange={set("site")}>
            <option value="">All</option>
            {(sites.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-payee">Person</Label>
          <NativeSelect id="f-payee" value={value.payee} onChange={set("payee")}>
            <option value="">All</option>
            {(payees.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-category">Category</Label>
          <NativeSelect id="f-category" value={value.category} onChange={set("category")}>
            <option value="">All</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-status">Status</Label>
          <NativeSelect id="f-status" value={value.status} onChange={set("status")}>
            <option value="">All</option>
            {TRANSACTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-from">From</Label>
          <Input id="f-from" className="h-10" type="date" value={value.from} max={value.to || undefined} onChange={set("from")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-to">To</Label>
          <Input id="f-to" className="h-10" type="date" value={value.to} min={value.from || undefined} onChange={set("to")} />
        </div>
      </div>
      {(sites.isError || payees.isError || categories.isError) && (
        <p role="alert" className="text-xs text-destructive">
          Some filter lists could not be loaded. Reload to try again.
        </p>
      )}
      {active && (
        <Button variant="ghost" size="sm" onClick={() => onChange(EMPTY_FILTERS)}>
          <X aria-hidden /> Clear filters
        </Button>
      )}
    </div>
  );
}
