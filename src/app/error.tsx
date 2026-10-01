"use client";

import { useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Catches unexpected render and server errors for every route (e.g. the database being unreachable). */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Only the digest is logged: error messages can contain request details
    if (error.digest) console.error(`Route error, digest ${error.digest}`);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <AlertCircle className="size-10 text-destructive" aria-hidden />
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="max-w-xs text-sm text-muted-foreground">
          This page could not be loaded. Your saved payments are safe. Try again in a moment.
        </p>
      </div>
      <Button size="lg" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
