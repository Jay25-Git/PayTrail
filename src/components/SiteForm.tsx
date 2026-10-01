"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBusiness } from "@/components/providers";

export type SiteFormValues = { name: string; location: string | null };

type Props = {
  initial?: { name: string; location: string | null };
  submitLabel: string;
  onSubmit: (values: SiteFormValues) => Promise<void>;
  onCancel?: () => void;
};

export function SiteForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const { projectLabel } = useBusiness();
  const [name, setName] = useState(initial?.name ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(`Enter a ${projectLabel.toLowerCase()} name.`);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSubmit({ name: trimmed, location: location.trim() || null });
      if (!initial) {
        setName("");
        setLocation("");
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
        <Label htmlFor="site-name">{projectLabel} name</Label>
        <Input
          id="site-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          disabled={saving}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="site-location">Location (optional)</Label>
        <Input
          id="site-location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          maxLength={200}
          disabled={saving}
        />
      </div>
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
