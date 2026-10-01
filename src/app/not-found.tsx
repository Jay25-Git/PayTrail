import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-5xl font-semibold text-muted-foreground">404</p>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="max-w-xs text-sm text-muted-foreground">That page does not exist or has moved.</p>
      </div>
      <Link href="/">
        <Button size="lg">Go to dashboard</Button>
      </Link>
    </main>
  );
}
