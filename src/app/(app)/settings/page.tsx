"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useCategories, useCategoryRules } from "@/lib/hooks/useLookups";
import { useBusiness } from "@/components/providers";
import { NativeSelect } from "@/components/NativeSelect";
import { ErrorState, LoadingRows } from "@/components/QueryState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Settings</h1>
      <BusinessSection />
      <CategoriesSection />
      <RulesSection />
      <AccountSection />
    </div>
  );
}

// ---------------------------------------------------------------- business
function BusinessSection() {
  const { id: businessId, name, projectLabel, role } = useBusiness();
  const router = useRouter();
  const [label, setLabel] = useState(projectLabel);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: async (next: string) => {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("businesses")
        .update({ project_label: next })
        .eq("id", businessId);
      if (err) throw new Error(err.message);
    },
    onSuccess: () => {
      setSaved(true);
      router.refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  const isAdmin = role === "admin";
  const trimmed = label.trim();

  return (
    <Section title="Business" hint={name}>
      <div className="space-y-1.5">
        <Label htmlFor="project-label">What you call a site or job</Label>
        <div className="flex gap-2">
          <Input
            id="project-label"
            className="h-10"
            value={label}
            maxLength={40}
            onChange={(e) => {
              setLabel(e.target.value);
              setSaved(false);
            }}
            disabled={!isAdmin || save.isPending}
          />
          <Button
            className="h-10"
            disabled={!isAdmin || !trimmed || trimmed === projectLabel || save.isPending}
            onClick={() => {
              setError(null);
              save.mutate(trimmed);
            }}
          >
            {save.isPending ? "Saving..." : "Save"}
          </Button>
        </div>
        {!isAdmin && <p className="text-xs text-muted-foreground">Only a business admin can change this.</p>}
        {saved && <p className="text-xs text-green-700">Saved.</p>}
        <FormError message={error} />
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- categories
function CategoriesSection() {
  const { id: businessId } = useBusiness();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["categories", businessId] });

  const add = useMutation({
    mutationFn: async (newName: string) => {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("categories")
        .insert({ business_id: businessId, name: newName, sort_order: 50 });
      if (err) {
        throw new Error(err.code === "23505" ? "You already have a category with that name." : err.message);
      }
    },
    onSuccess: async () => {
      setName("");
      setError(null);
      await refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("categories")
        .update({ is_active })
        .eq("business_id", businessId)
        .eq("id", id);
      if (err) throw new Error(err.message);
    },
    onSuccess: refresh,
    onError: (err: Error) => setError(err.message),
  });

  return (
    <Section
      title="Categories"
      hint="Starter categories are shared by every business. Add your own for anything else."
    >
      {categories.isPending && <LoadingRows rows={3} />}
      {categories.isError && <ErrorState message={categories.error.message} onRetry={() => categories.refetch()} />}
      {categories.isSuccess && (
        <ul className="divide-y rounded-lg border">
          {categories.data.map((c) => (
            <li key={c.id} className="flex items-center gap-2 px-3 py-2">
              <span className={c.is_active ? "flex-1" : "flex-1 text-muted-foreground line-through"}>{c.name}</span>
              {c.business_id === null ? (
                <Badge variant="secondary">Starter</Badge>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: c.id, is_active: !c.is_active })}
                >
                  {c.is_active ? "Hide" : "Show"}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = name.trim();
          if (!trimmed) {
            setError("Enter a category name.");
            return;
          }
          setError(null);
          add.mutate(trimmed);
        }}
      >
        <Input
          className="h-10"
          placeholder="New category"
          aria-label="New category name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          disabled={add.isPending}
        />
        <Button type="submit" className="h-10" disabled={add.isPending}>
          Add
        </Button>
      </form>
      <FormError message={error} />
    </Section>
  );
}

// ---------------------------------------------------------------- keyword rules
function RulesSection() {
  const { id: businessId } = useBusiness();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const rules = useCategoryRules();
  const [keyword, setKeyword] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["category_rules", businessId] });
  const categoryName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));

  const add = useMutation({
    mutationFn: async ({ kw, category }: { kw: string; category: string }) => {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("category_rules")
        .insert({ business_id: businessId, keyword: kw, category_id: category });
      if (err) throw new Error(err.message);
    },
    onSuccess: async () => {
      setKeyword("");
      setError(null);
      await refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("category_rules")
        .delete()
        .eq("business_id", businessId)
        .eq("id", id);
      if (err) throw new Error(err.message);
    },
    onSuccess: refresh,
    onError: (err: Error) => setError(err.message),
  });

  return (
    <Section
      title="Keyword rules"
      hint='When a payment note or payee name contains a keyword, suggest that category. Example: "diesel" gives Fuel.'
    >
      {rules.isPending && <LoadingRows rows={2} />}
      {rules.isError && <ErrorState message={rules.error.message} onRetry={() => rules.refetch()} />}
      {rules.isSuccess && rules.data.length === 0 && (
        <p className="text-sm text-muted-foreground">No rules yet.</p>
      )}
      {rules.isSuccess && rules.data.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {rules.data.map((r) => (
            <li key={r.id} className="flex items-center gap-2 px-3 py-2">
              <span className="flex-1 truncate">
                <span className="font-medium">{r.keyword}</span>
                <span className="text-muted-foreground"> → {categoryName.get(r.category_id) ?? "Unknown"}</span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete rule ${r.keyword}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(r.id)}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const kw = keyword.trim().toLowerCase();
          if (!kw || !categoryId) {
            setError("Enter a keyword and choose a category.");
            return;
          }
          setError(null);
          add.mutate({ kw, category: categoryId });
        }}
      >
        <Input
          className="h-10"
          placeholder="Keyword"
          aria-label="Keyword"
          value={keyword}
          maxLength={60}
          onChange={(e) => setKeyword(e.target.value)}
          disabled={add.isPending}
        />
        <NativeSelect
          aria-label="Category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          disabled={add.isPending}
        >
          <option value="">Choose category</option>
          {(categories.data ?? [])
            .filter((c) => c.is_active)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </NativeSelect>
        <Button type="submit" className="h-10" disabled={add.isPending}>
          Add rule
        </Button>
      </form>
      <FormError message={error} />
    </Section>
  );
}

// ---------------------------------------------------------------- account
function AccountSection() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <Section title="Account">
      <Button variant="outline" onClick={signOut} disabled={busy}>
        {busy ? "Signing out..." : "Sign out"}
      </Button>
    </Section>
  );
}
