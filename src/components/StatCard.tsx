import Link from "next/link";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

type StatCardProps = {
  label: string;
  value: string;
  detail?: string;
  /** Makes the whole card a link. */
  href?: string;
  tone?: "default" | "warning";
  loading?: boolean;
};

export function StatCard({ label, value, detail, href, tone = "default", loading }: StatCardProps) {
  const body = (
    <div
      className={cn(
        "h-full rounded-xl border p-4",
        tone === "warning" && "border-amber-300 bg-amber-50 text-amber-950",
        href && "transition-colors hover:bg-muted/50",
        href && tone === "warning" && "hover:bg-amber-100",
      )}
    >
      <div className={cn("text-xs font-medium", tone === "warning" ? "text-amber-800" : "text-muted-foreground")}>
        {label}
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-8 w-28" />
      ) : (
        <div className="mt-1 line-clamp-2 break-words text-xl font-semibold tabular-nums sm:text-2xl">{value}</div>
      )}
      {detail && !loading && (
        <div className={cn("mt-0.5 text-xs", tone === "warning" ? "text-amber-800" : "text-muted-foreground")}>{detail}</div>
      )}
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}
