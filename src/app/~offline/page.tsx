import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { RetryButton } from "./RetryButton";

export const metadata: Metadata = { title: "Offline" };

/** Precached by the service worker and shown when a page cannot be loaded. Must not need the network or a session. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <WifiOff className="size-10 text-muted-foreground" aria-hidden />
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">You&apos;re offline</h1>
        <p className="max-w-xs text-sm text-muted-foreground">
          PayTrail needs a connection to load your payments. Nothing you saved has been lost. Reconnect and try again.
        </p>
      </div>
      <RetryButton />
    </main>
  );
}
