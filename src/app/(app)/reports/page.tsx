"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addMonths, currentISTMonth, formatIST, monthTitle } from "@/lib/date";
import { formatINR } from "@/lib/money";
import { useSites } from "@/lib/hooks/useLookups";
import type { ApiError } from "@/lib/types";
import { useBusiness } from "@/components/providers";
import { NativeSelect } from "@/components/NativeSelect";
import { ErrorState, LoadingRows } from "@/components/QueryState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ArchivedReport = { month: string; total_amount: number; payment_count: number; generated_at: string };

const MONTHS_SHOWN = 12;

async function callMonthly(month: string, method: "GET" | "POST") {
  const res = await fetch(`/api/reports/monthly/${month}`, { method });
  const body = (await res.json().catch(() => null)) as (ApiError & { url?: string }) | null;
  if (!res.ok) throw new Error(body?.error ?? "Something went wrong. Try again.");
  return body;
}

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Reports</h1>
      <MonthlyArchive />
      <CustomExport />
    </div>
  );
}

// ---------------------------------------------------------------- monthly archive
function MonthlyArchive() {
  const { id: businessId } = useBusiness();
  const queryClient = useQueryClient();
  const [busyMonth, setBusyMonth] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const archive = useQuery({
    queryKey: ["monthly_reports", businessId],
    queryFn: async (): Promise<ArchivedReport[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("monthly_reports")
        .select("month, total_amount, payment_count, generated_at")
        .eq("business_id", businessId)
        .order("month", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => ({
        month: r.month as string,
        total_amount: Number(r.total_amount),
        payment_count: Number(r.payment_count),
        generated_at: r.generated_at as string,
      }));
    },
  });

  const generate = useMutation({
    mutationFn: (month: string) => callMonthly(month, "POST"),
    onMutate: (month) => {
      setBusyMonth(month);
      setErrors((e) => ({ ...e, [month]: "" }));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["monthly_reports", businessId] }),
    onError: (err: Error, month) => setErrors((e) => ({ ...e, [month]: err.message })),
    onSettled: () => setBusyMonth(null),
  });

  async function download(month: string) {
    setBusyMonth(month);
    setErrors((e) => ({ ...e, [month]: "" }));
    try {
      const body = await callMonthly(month, "GET");
      if (body?.url) window.location.assign(body.url);
    } catch (err) {
      setErrors((e) => ({ ...e, [month]: err instanceof Error ? err.message : "Could not download" }));
    } finally {
      setBusyMonth(null);
    }
  }

  const current = currentISTMonth();
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => addMonths(current, -i));
  const byMonth = new Map((archive.data ?? []).map((r) => [r.month, r]));
  // Older archived months beyond the window stay reachable
  const older = (archive.data ?? []).map((r) => r.month).filter((m) => !months.includes(m));

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-semibold">Monthly reports</h2>
        <p className="text-sm text-muted-foreground">
          A PDF is created automatically on the 1st of each month for the month before. You can also generate one any
          time.
        </p>
      </div>

      {archive.isPending && <LoadingRows rows={4} />}
      {archive.isError && <ErrorState message={archive.error.message} onRetry={() => archive.refetch()} />}

      {archive.isSuccess && (
        <ul className="space-y-2">
          {[...months, ...older].map((month) => {
            const report = byMonth.get(month);
            const busy = busyMonth === month;
            return (
              <li key={month} className="space-y-2 rounded-xl border p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <FileText className="hidden size-5 shrink-0 text-muted-foreground sm:block" aria-hidden />
                  <div className="min-w-[10rem] flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      {monthTitle(month)}
                      {month === current && <Badge variant="secondary">In progress</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {report
                        ? `${formatINR(report.total_amount)} · ${report.payment_count} payments · generated ${formatIST(report.generated_at)}`
                        : "Not generated yet"}
                    </div>
                  </div>
                  {report ? (
                    <div className="flex w-full gap-2 sm:w-auto">
                      <Button size="sm" onClick={() => download(month)} disabled={busy}>
                        <Download aria-hidden /> Download
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => generate.mutate(month)} disabled={busy}>
                        <RefreshCw aria-hidden /> {busy && generate.isPending ? "Working..." : "Regenerate"}
                      </Button>
                    </div>
                  ) : (
                    <Button className="w-full sm:w-auto" size="sm" onClick={() => generate.mutate(month)} disabled={busy}>
                      {busy ? "Generating..." : "Generate now"}
                    </Button>
                  )}
                </div>
                {errors[month] && (
                  <p role="alert" className="text-sm text-destructive">
                    {errors[month]}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- custom export
function CustomExport() {
  const { projectLabel } = useBusiness();
  const sites = useSites();
  const [site, setSite] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const rangeInvalid = Boolean(from && to && from > to);
  const params = new URLSearchParams();
  if (site) params.set("site", site);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const href = (format: "xlsx" | "pdf") => `/api/reports/export?${params.toString()}${params.size ? "&" : ""}format=${format}`;

  const linkClass =
    "inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium hover:bg-muted sm:flex-none sm:px-4";

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div>
        <h2 className="font-semibold">Custom export</h2>
        <p className="text-sm text-muted-foreground">
          Paid and verified payments, by {projectLabel.toLowerCase()} and/or date range. Leave a field empty for all.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="x-site">{projectLabel}</Label>
          <NativeSelect id="x-site" value={site} onChange={(e) => setSite(e.target.value)} disabled={sites.isPending}>
            <option value="">All</option>
            {(sites.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="x-from">From</Label>
          <Input id="x-from" className="h-10" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="x-to">To</Label>
          <Input id="x-to" className="h-10" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {sites.isError && <p className="text-sm text-destructive">Could not load the list. Reload to try again.</p>}
      {rangeInvalid && (
        <p role="alert" className="text-sm text-destructive">
          The start date must not be after the end date.
        </p>
      )}

      <div className="flex gap-2">
        {rangeInvalid ? (
          <>
            <span className={`${linkClass} cursor-not-allowed opacity-50`} aria-disabled>
              <Download className="size-4" aria-hidden /> Excel
            </span>
            <span className={`${linkClass} cursor-not-allowed opacity-50`} aria-disabled>
              <Download className="size-4" aria-hidden /> PDF
            </span>
          </>
        ) : (
          <>
            <a href={href("xlsx")} className={linkClass}>
              <Download className="size-4" aria-hidden /> Excel
            </a>
            <a href={href("pdf")} className={linkClass}>
              <Download className="size-4" aria-hidden /> PDF
            </a>
          </>
        )}
      </div>
    </section>
  );
}
