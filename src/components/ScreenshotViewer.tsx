"use client";

import { useQuery } from "@tanstack/react-query";
import { getSignedScreenshotUrl } from "@/lib/screenshots";
import { ErrorState } from "@/components/QueryState";
import { Skeleton } from "@/components/ui/skeleton";

/** Shows a private screenshot through a short-lived signed URL. */
export function ScreenshotViewer({ path }: { path: string | null }) {
  const url = useQuery({
    queryKey: ["screenshot-url", path],
    enabled: Boolean(path),
    // Signed for 5 minutes; refetch a little before that
    staleTime: 4 * 60 * 1000,
    queryFn: () => getSignedScreenshotUrl(path as string, 300),
  });

  if (!path) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
        No proof attached
      </div>
    );
  }
  if (url.isPending) return <Skeleton className="h-72 w-full rounded-xl" />;
  if (url.isError) return <ErrorState message="Could not load the screenshot." onRetry={() => url.refetch()} />;

  return (
    <a href={url.data} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border bg-muted">
      {/* Signed Supabase URL: next/image would need remote host config for a short-lived link */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url.data} alt="Payment screenshot" className="mx-auto max-h-[70vh] w-auto object-contain" />
    </a>
  );
}
