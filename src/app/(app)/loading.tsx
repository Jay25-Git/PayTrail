import { LoadingRows } from "@/components/QueryState";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown while the signed-in shell loads on first visit or hard navigation. */
export default function AppLoading() {
  return (
    <div className="space-y-4 p-4 md:ml-60 md:p-8">
      <Skeleton className="h-7 w-40" />
      <LoadingRows rows={4} />
    </div>
  );
}
