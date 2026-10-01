"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const LABEL_SUGGESTIONS = ["Site", "Project", "Branch", "Job", "Client"];

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [projectLabel, setProjectLabel] = useState("Project");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Enter your business name.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, projectLabel: projectLabel || "Project" }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Something went wrong. Try again.");
      }
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-5" noValidate>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Set up your business</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            This takes a few seconds. You can change these later in Settings.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="name">Business name</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sun Power Distributors"
            maxLength={120}
            disabled={submitting}
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="label">What do you call a place or job you spend money on?</Label>
          <Input
            id="label"
            list="label-suggestions"
            value={projectLabel}
            onChange={(e) => setProjectLabel(e.target.value)}
            maxLength={40}
            disabled={submitting}
          />
          <datalist id="label-suggestions">
            {LABEL_SUGGESTIONS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <p className="text-xs text-muted-foreground">
            Shown across the app, for example &quot;{projectLabel || "Project"}s&quot; in the menu.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? "Creating..." : "Create business"}
        </Button>
      </form>
    </main>
  );
}
