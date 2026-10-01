"use client";

import { useRouter } from "next/navigation";
import { TransactionForm } from "@/components/TransactionForm";

export default function AddPaymentPage() {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Add payment</h1>
        <p className="text-sm text-muted-foreground">Enter the details by hand. You can attach a screenshot as proof.</p>
      </div>
      <TransactionForm
        mode="create"
        onSaved={(tx, { another }) => {
          if (!another) router.push(`/transactions/${tx.id}`);
        }}
      />
    </div>
  );
}
