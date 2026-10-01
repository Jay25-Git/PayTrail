"use client";

import { use, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ImagePlus } from "lucide-react";
import { formatINR } from "@/lib/money";
import { formatIST } from "@/lib/date";
import { friendlyMessage } from "@/lib/errors";
import { removeScreenshot, uploadScreenshot } from "@/lib/screenshots";
import { useBusiness } from "@/components/providers";
import { ScreenshotViewer } from "@/components/ScreenshotViewer";
import { StatusBadge, TypeBadge } from "@/components/TransactionCard";
import { TransactionForm } from "@/components/TransactionForm";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ApiError, Transaction } from "@/lib/types";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

export default function TransactionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { id: businessId, projectLabel } = useBusiness();
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [failedFile, setFailedFile] = useState<File | null>(null);

  const detailKey = ["transactions", businessId, "detail", id];
  const tx = useQuery({
    queryKey: detailKey,
    queryFn: async (): Promise<Transaction | null> => {
      const res = await fetch(`/api/transactions/${id}`);
      if (res.status === 404) return null;
      const body = (await res.json().catch(() => null)) as ({ item: Transaction } & ApiError) | null;
      if (!res.ok || !body) throw new Error(body?.error ?? "Could not load payment");
      return body.item;
    },
  });

  const back = (
    <Link href="/transactions" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> Payments
    </Link>
  );

  if (tx.isPending) {
    return (
      <div className="space-y-4">
        {back}
        <LoadingRows rows={3} />
      </div>
    );
  }
  if (tx.isError) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={tx.error.message} onRetry={() => tx.refetch()} />
      </div>
    );
  }
  if (!tx.data) {
    return (
      <div className="space-y-4">
        {back}
        <EmptyState title="Payment not found" hint="It may have been deleted." />
      </div>
    );
  }
  const data = tx.data;

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["transactions", businessId] });
    await queryClient.invalidateQueries({ queryKey: ["site_spend", businessId] });
    await queryClient.invalidateQueries({ queryKey: ["payees", businessId] });
  }

  async function onFileChosen(file: File | null) {
    if (!file) return;
    setActionError(null);
    setDuplicateId(null);
    setFailedFile(null);
    setUploading(true);
    let uploadedPath: string | null = null;
    try {
      const uploaded = await uploadScreenshot(businessId, file, data.paid_at);
      uploadedPath = uploaded.path;
      const res = await fetch(`/api/transactions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ screenshot_path: uploaded.path, screenshot_hash: uploaded.hash, has_proof: true }),
      });
      const body = (await res.json().catch(() => null)) as (ApiError & { item?: Transaction }) | null;
      if (!res.ok) {
        setDuplicateId(body?.existingId ?? null);
        throw new Error(body?.error ?? "Could not attach the screenshot");
      }
      // The old file is no longer referenced once the record points at the new one
      if (data.screenshot_path) void removeScreenshot(data.screenshot_path);
      uploadedPath = null;
      await refresh();
    } catch (err) {
      if (uploadedPath) void removeScreenshot(uploadedPath);
      setActionError(friendlyMessage(err, "Could not attach the screenshot"));
      // Keep the chosen file so "Try again" does not make the person pick it again
      setFailedFile(file);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function onDelete() {
    setActionError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as ApiError | null;
        throw new Error(body?.error ?? "Could not delete the payment");
      }
      await refresh();
      router.replace("/transactions");
    } catch (err) {
      setActionError(friendlyMessage(err, "Could not delete the payment"));
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  const counts = data.status === "paid" || data.status === "verified";

  return (
    <div className="space-y-5">
      {back}

      <div className="flex items-start justify-between gap-3">
        <div>
          <div className={counts ? "text-3xl font-semibold tabular-nums" : "text-3xl font-semibold tabular-nums text-muted-foreground line-through"}>
            {formatINR(data.amount)}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            <StatusBadge status={data.status} />
            <TypeBadge type={data.type} />
            {!data.has_proof && <Badge variant="outline">No proof</Badge>}
            {data.needs_review && <Badge className="bg-amber-100 text-amber-900">Needs review</Badge>}
          </div>
        </div>
      </div>

      {!counts && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          This payment is {data.status}, so it is not included in your totals.
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-3">
          <ScreenshotViewer path={data.screenshot_path} />
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Choose screenshot"
            onChange={(e) => void onFileChosen(e.target.files?.[0] ?? null)}
          />
          <Button variant="outline" className="w-full" disabled={uploading} onClick={() => fileInput.current?.click()}>
            <ImagePlus aria-hidden />
            {uploading ? "Uploading..." : data.screenshot_path ? "Replace screenshot" : "Add screenshot"}
          </Button>
        </div>

        <div className="space-y-3">
          {editing ? (
            <div className="rounded-xl border p-4">
              <TransactionForm
                mode="edit"
                initial={data}
                onSaved={() => {
                  setEditing(false);
                }}
              />
              <Button variant="ghost" className="mt-2" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <>
              <dl className="divide-y rounded-xl border px-4">
                <Row label="Paid to">{data.payee?.name ?? "Not set"}</Row>
                <Row label={projectLabel}>{data.site?.name ?? "Not set"}</Row>
                <Row label="Category">{data.category?.name ?? "Not set"}</Row>
                <Row label="Date (IST)">{formatIST(data.paid_at)}</Row>
                <Row label="UTR">{data.utr ?? "None"}</Row>
                {data.note && <Row label="Note">{data.note}</Row>}
              </dl>
              <Button className="w-full" onClick={() => setEditing(true)}>
                Edit details
              </Button>
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-lg border border-destructive/30 px-3 py-2 text-sm text-destructive">
          {actionError}
          {duplicateId && (
            <>
              {" "}
              <Link href={`/transactions/${duplicateId}`} className="font-medium underline">
                View the existing payment
              </Link>
            </>
          )}
          {failedFile && !duplicateId && (
            <Button
              variant="outline"
              size="sm"
              className="ml-2"
              disabled={uploading}
              onClick={() => void onFileChosen(failedFile)}
            >
              Try again
            </Button>
          )}
        </div>
      )}

      <div className="border-t pt-4">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Delete this payment? It will be removed from totals.</span>
            <Button variant="destructive" onClick={onDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Yes, delete"}
            </Button>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Keep
            </Button>
          </div>
        ) : (
          <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
            Delete payment
          </Button>
        )}
      </div>
    </div>
  );
}
