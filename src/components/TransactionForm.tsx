"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ImagePlus, X } from "lucide-react";
import { transactionFormSchema, type TransactionFormValues } from "@/lib/schemas";
import { fromISTInput, nowISTInput, toISTInput } from "@/lib/date";
import { friendlyMessage } from "@/lib/errors";
import { removeScreenshot, uploadScreenshot, type UploadedScreenshot } from "@/lib/screenshots";
import { useCategories, usePayees, useSites } from "@/lib/hooks/useLookups";
import { TRANSACTION_STATUSES, TRANSACTION_TYPES, TYPE_LABEL, type Transaction } from "@/lib/types";
import { useBusiness } from "@/components/providers";
import { NativeSelect } from "@/components/NativeSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const NEW_PAYEE = "__new__";

type Props = {
  mode: "create" | "edit";
  initial?: Transaction;
  onSaved: (tx: Transaction, opts: { another: boolean }) => void;
};

class ApiFailure extends Error {
  existingId?: string;
  constructor(message: string, existingId?: string) {
    super(message);
    this.existingId = existingId;
  }
}

async function requestJson<T>(url: string, method: "POST" | "PATCH", body: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string; existingId?: string }) | null;
  if (!res.ok || !data) {
    throw new ApiFailure(data?.error ?? "Could not save. Try again.", data?.existingId);
  }
  return data;
}

function defaultsFor(initial?: Transaction): TransactionFormValues {
  return {
    amount: initial ? String(initial.amount) : "",
    type: initial?.type ?? "expense",
    status: initial?.status ?? "paid",
    paid_at: initial ? toISTInput(initial.paid_at) : nowISTInput(),
    utr: initial?.utr ?? "",
    payee_id: initial?.payee_id ?? "",
    new_payee_name: "",
    site_id: initial?.site_id ?? "",
    category_id: initial?.category_id ?? "",
    note: initial?.note ?? "",
  };
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}

export function TransactionForm({ mode, initial, onSaved }: Props) {
  const { id: businessId, projectLabel } = useBusiness();
  const queryClient = useQueryClient();
  const sites = useSites();
  const categories = useCategories();
  const payees = usePayees();

  const lastSiteKey = `paytrail:lastSite:${businessId}`;
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: defaultsFor(initial),
  });
  const { register, handleSubmit, control, setValue, reset, setError, formState } = form;
  const { errors, isSubmitting } = formState;

  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const siteRestored = useRef(false);

  const status = useWatch({ control, name: "status" });
  const payeeChoice = useWatch({ control, name: "payee_id" });

  // Create mode: preselect the last used site once the list has loaded.
  useEffect(() => {
    if (mode !== "create" || siteRestored.current || !sites.data) return;
    siteRestored.current = true;
    try {
      const last = window.localStorage.getItem(lastSiteKey);
      if (last && sites.data.some((s) => s.id === last && s.is_active)) {
        setValue("site_id", last);
      }
    } catch {
      // localStorage unavailable (private mode); skip the convenience
    }
  }, [mode, sites.data, lastSiteKey, setValue]);

  const submit = (another: boolean) =>
    handleSubmit(async (values) => {
      setFormError(null);
      setDuplicateId(null);
      setNotice(null);

      let uploaded: UploadedScreenshot | null = null;
      try {
        let payeeId: string | null = values.payee_id || null;
        if (values.payee_id === NEW_PAYEE) {
          if (!values.new_payee_name) {
            setError("new_payee_name", { message: "Enter the person's name" });
            return;
          }
          const created = await requestJson<{ item: { id: string } }>("/api/payees", "POST", {
            name: values.new_payee_name,
          });
          payeeId = created.item.id;
          await queryClient.invalidateQueries({ queryKey: ["payees", businessId] });
        }

        const paidAt = fromISTInput(values.paid_at);
        if (mode === "create" && file) {
          uploaded = await uploadScreenshot(businessId, file, paidAt);
        }

        const body = {
          amount: values.amount,
          type: values.type,
          status: values.status,
          paid_at: paidAt,
          utr: values.utr || null,
          payee_id: payeeId,
          site_id: values.site_id || null,
          category_id: values.category_id || null,
          note: values.note || null,
          ...(uploaded
            ? { screenshot_path: uploaded.path, screenshot_hash: uploaded.hash, has_proof: true }
            : mode === "create"
              ? { has_proof: false }
              : {}),
        };

        const result =
          mode === "create"
            ? await requestJson<{ item: Transaction }>("/api/transactions", "POST", body)
            : await requestJson<{ item: Transaction }>(`/api/transactions/${initial?.id}`, "PATCH", body);

        await queryClient.invalidateQueries({ queryKey: ["transactions", businessId] });
        await queryClient.invalidateQueries({ queryKey: ["site_spend", businessId] });
        await queryClient.invalidateQueries({ queryKey: ["payees", businessId] });

        if (values.site_id) {
          try {
            window.localStorage.setItem(lastSiteKey, values.site_id);
          } catch {
            // ignore
          }
        }

        if (mode === "create" && another) {
          reset({ ...defaultsFor(), site_id: values.site_id });
          setFile(null);
          setFileKey((k) => k + 1);
          setNotice("Saved. Add the next payment.");
        }
        onSaved(result.item, { another });
      } catch (err) {
        if (uploaded) void removeScreenshot(uploaded.path);
        if (err instanceof ApiFailure) {
          setFormError(err.message);
          setDuplicateId(err.existingId ?? null);
        } else {
          setFormError(friendlyMessage(err, "Could not save. Try again."));
        }
      }
    });

  const activeSites = (sites.data ?? []).filter((s) => s.is_active || s.id === initial?.site_id);
  const activeCategories = (categories.data ?? []).filter((c) => c.is_active || c.id === initial?.category_id);

  return (
    <form onSubmit={submit(false)} className="space-y-4" noValidate>
      {notice && (
        <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          {notice}
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="amount">Amount (₹)</Label>
        <Input
          id="amount"
          className="h-12 text-2xl font-semibold"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          aria-invalid={Boolean(errors.amount)}
          {...register("amount", {
            setValueAs: (v: string) => v.replace(/[₹,\s]/g, ""),
          })}
        />
        <FieldError message={errors.amount?.message} />
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Type</legend>
        <div className="grid grid-cols-3 gap-2">
          {TRANSACTION_TYPES.map((t) => (
            <label
              key={t}
              className="flex h-10 cursor-pointer items-center justify-center rounded-lg border px-1 text-center text-xs font-medium sm:text-sm has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground"
            >
              <input type="radio" value={t} className="sr-only" {...register("type")} />
              {TYPE_LABEL[t]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="paid_at">Date and time (IST)</Label>
          <Input id="paid_at" className="h-10" type="datetime-local" aria-invalid={Boolean(errors.paid_at)} {...register("paid_at")} />
          <FieldError message={errors.paid_at?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" {...register("status")}>
            {TRANSACTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      {(status === "failed" || status === "pending") && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          Only paid or verified payments count towards your totals.
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="site_id">{projectLabel}</Label>
        <NativeSelect id="site_id" {...register("site_id")} disabled={sites.isPending}>
          <option value="">{sites.isPending ? "Loading..." : "None"}</option>
          {activeSites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
        {sites.isError && <FieldError message="Could not load the list. Reload to try again." />}
        {sites.isSuccess && activeSites.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No {projectLabel.toLowerCase()} yet. <Link href="/sites" className="underline">Create one</Link>.
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payee_id">Paid to</Label>
        <NativeSelect id="payee_id" {...register("payee_id")} disabled={payees.isPending}>
          <option value="">{payees.isPending ? "Loading..." : "Not set"}</option>
          {(payees.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value={NEW_PAYEE}>+ New person...</option>
        </NativeSelect>
        {payees.isError && <FieldError message="Could not load people. Reload to try again." />}
        {payeeChoice === NEW_PAYEE && (
          <>
            <Input
              className="h-10"
              placeholder="Person's name"
              aria-label="New person's name"
              aria-invalid={Boolean(errors.new_payee_name)}
              {...register("new_payee_name")}
            />
            <FieldError message={errors.new_payee_name?.message} />
          </>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="category_id">Category</Label>
        <NativeSelect id="category_id" {...register("category_id")} disabled={categories.isPending}>
          <option value="">{categories.isPending ? "Loading..." : "Not set"}</option>
          {activeCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        {categories.isError && <FieldError message="Could not load categories. Reload to try again." />}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="utr">UTR / reference (optional)</Label>
        <Input id="utr" className="h-10 uppercase" autoCapitalize="characters" autoComplete="off" {...register("utr")} />
        <FieldError message={errors.utr?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="note">Note (optional)</Label>
        <Textarea id="note" rows={2} maxLength={500} {...register("note")} />
        <FieldError message={errors.note?.message} />
      </div>

      {mode === "create" && (
        <div className="space-y-1.5">
          <Label htmlFor="screenshot">Payment screenshot (optional)</Label>
          {file ? (
            <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <ImagePlus className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remove screenshot"
                onClick={() => {
                  setFile(null);
                  setFileKey((k) => k + 1);
                }}
              >
                <X aria-hidden />
              </Button>
            </div>
          ) : (
            <>
              <input
                key={fileKey}
                id="screenshot"
                type="file"
                accept="image/*"
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:font-medium"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                Without a screenshot the payment is saved as &quot;No proof&quot; (for example cash). You can add one later.
              </p>
            </>
          )}
        </div>
      )}

      {formError && (
        <div role="alert" className="rounded-lg border border-destructive/30 px-3 py-2 text-sm text-destructive">
          {formError}
          {duplicateId && (
            <>
              {" "}
              <Link href={`/transactions/${duplicateId}`} className="font-medium underline">
                View the existing payment
              </Link>
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" className="h-10 flex-1 sm:flex-none" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : mode === "create" ? "Save" : "Save changes"}
        </Button>
        {mode === "create" && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 flex-1 sm:flex-none"
            disabled={isSubmitting}
            onClick={submit(true)}
          >
            Save and add another
          </Button>
        )}
      </div>
    </form>
  );
}
