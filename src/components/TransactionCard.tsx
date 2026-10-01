import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatINR } from "@/lib/money";
import { formatIST } from "@/lib/date";
import { Badge } from "@/components/ui/badge";
import { TYPE_LABEL, type Transaction } from "@/lib/types";

export function StatusBadge({ status }: { status: Transaction["status"] }) {
  if (status === "paid") return null;
  const tone =
    status === "verified"
      ? "bg-green-100 text-green-800"
      : status === "failed"
        ? "bg-red-100 text-red-800"
        : "bg-amber-100 text-amber-900";
  return <Badge className={tone}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
}

export function TypeBadge({ type }: { type: Transaction["type"] }) {
  if (type === "expense") return null;
  const tone = type === "advance" ? "bg-blue-100 text-blue-800" : "bg-purple-100 text-purple-800";
  return <Badge className={tone}>{TYPE_LABEL[type]}</Badge>;
}

export function TransactionCard({ tx }: { tx: Transaction }) {
  const counts = tx.status === "paid" || tx.status === "verified";
  return (
    <li>
      <Link
        href={`/transactions/${tx.id}`}
        className="flex items-center gap-3 rounded-xl border p-3 hover:bg-muted/50"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{tx.payee?.name ?? "Unknown payee"}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {[tx.site?.name, formatIST(tx.paid_at)].filter(Boolean).join(" · ")}
          </div>
          <div className="flex flex-wrap gap-1">
            {tx.category ? <Badge variant="secondary">{tx.category.name}</Badge> : <Badge variant="outline">No category</Badge>}
            <TypeBadge type={tx.type} />
            <StatusBadge status={tx.status} />
            {!tx.has_proof && <Badge variant="outline">No proof</Badge>}
            {tx.needs_review && <Badge className="bg-amber-100 text-amber-900">Needs review</Badge>}
          </div>
        </div>
        <div className={counts ? "text-right font-semibold tabular-nums" : "text-right font-semibold tabular-nums text-muted-foreground line-through"}>
          {formatINR(tx.amount)}
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
