"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/NativeSelect";
import { useCategories } from "@/lib/hooks/useLookups";

export type PayeeFormValues = {
  name: string;
  upi_id: string | null;
  phone: string | null;
  default_category_id: string | null;
  is_personal: boolean;
};

type Props = {
  initial?: PayeeFormValues;
  submitLabel: string;
  onSubmit: (values: PayeeFormValues) => Promise<void>;
  onCancel?: () => void;
};

export function PayeeForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const categories = useCategories();
  const [name, setName] = useState(initial?.name ?? "");
  const [upi, setUpi] = useState(initial?.upi_id ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [categoryId, setCategoryId] = useState(initial?.default_category_id ?? "");
  const [personal, setPersonal] = useState(initial?.is_personal ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Enter a name.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        upi_id: upi.trim() || null,
        phone: phone.trim() || null,
        default_category_id: personal ? null : categoryId || null,
        is_personal: personal,
      });
      if (!initial) {
        setName("");
        setUpi("");
        setPhone("");
        setCategoryId("");
        setPersonal(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="payee-name">Name</Label>
        <Input id="payee-name" className="h-10" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} disabled={saving} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="payee-upi">UPI ID (optional)</Label>
          <Input id="payee-upi" className="h-10" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@bank" autoCapitalize="none" disabled={saving} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="payee-phone">Phone (optional)</Label>
          <Input id="payee-phone" className="h-10" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={saving} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="payee-category">Default category</Label>
        <NativeSelect
          id="payee-category"
          value={personal ? "" : categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          disabled={saving || personal}
        >
          <option value="">None</option>
          {(categories.data ?? [])
            .filter((c) => c.is_active)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </NativeSelect>
        {categories.isError && (
          <p role="alert" className="text-xs text-destructive">
            Could not load categories. Reload to try again.
          </p>
        )}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4"
          checked={personal}
          onChange={(e) => setPersonal(e.target.checked)}
          disabled={saving}
        />
        <span>
          Personal UPI ID
          <span className="block text-xs text-muted-foreground">
            Used for several kinds of payments, so a default category is never applied automatically.
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
