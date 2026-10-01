"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MONTH_PATTERN, addMonths, currentISTMonth, formatISTDate, monthTitle } from "@/lib/date";
import { formatINR } from "@/lib/money";
import { allDaysOfMonth } from "@/lib/reports/summary";
import type { ApiError, DailyResponse } from "@/lib/types";
import { useBusiness } from "@/components/providers";
import { EmptyState, ErrorState, LoadingRows } from "@/components/QueryState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

export default function DailyPage() {
  const { id: businessId } = useBusiness();
  const thisMonth = currentISTMonth();
  const [month, setMonth] = useState(thisMonth);

  const daily = useQuery({
    queryKey: ["transactions", businessId, "daily", month],
    queryFn: async (): Promise<DailyResponse> => {
      const res = await fetch(`/api/daily?month=${month}`);
      const body = (await res.json().catch(() => null)) as (DailyResponse & ApiError) | null;
      if (!res.ok || !body) throw new Error(body?.error ?? "Could not load daily totals");
      return body;
    },
  });

  const data = daily.data;
  const chart = data
    ? allDaysOfMonth(month).map((day) => ({
        day: Number(day.slice(8, 10)),
        total: data.days.find((d) => d.day === day)?.total ?? 0,
      }))
    : [];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Daily</h1>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft aria-hidden />
        </Button>
        <Input
          className="h-10 flex-1"
          type="month"
          aria-label="Month"
          value={month}
          max={thisMonth}
          onChange={(e) => {
            if (MONTH_PATTERN.test(e.target.value)) setMonth(e.target.value);
          }}
        />
        <Button
          variant="outline"
          size="icon"
          aria-label="Next month"
          disabled={month >= thisMonth}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>

      {daily.isPending && (
        <>
          <Skeleton className="h-56 w-full rounded-xl" />
          <LoadingRows rows={4} />
        </>
      )}
      {daily.isError && <ErrorState message={daily.error.message} onRetry={() => daily.refetch()} />}

      {data && (
        <>
          <div className="flex items-baseline justify-between rounded-xl bg-muted/60 px-4 py-3">
            <div>
              <div className="text-xs text-muted-foreground">{monthTitle(month)}</div>
              <div className="text-2xl font-semibold tabular-nums">{formatINR(data.total)}</div>
            </div>
            <div className="text-right text-sm text-muted-foreground">
              <div>
                {data.count} {data.count === 1 ? "payment" : "payments"}
              </div>
              <div>{formatINR(data.dailyAverage)} per day</div>
            </div>
          </div>

          {data.days.length === 0 ? (
            <EmptyState title="No payments this month" hint="Paid and verified payments appear here, day by day." />
          ) : (
            <>
              <div className="h-56 w-full rounded-xl border p-2" role="img" aria-label="Bar chart of daily spend">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="day" tickLine={false} fontSize={11} interval="preserveStartEnd" />
                    <YAxis
                      width={44}
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                    />
                    <Tooltip
                      formatter={(value) => [formatINR(Number(value)), "Spent"]}
                      labelFormatter={(label) => `Day ${label}`}
                    />
                    <Bar dataKey="total" fill="#2563eb" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <ul className="space-y-2">
                {[...data.days].reverse().map((d) => (
                  <li key={d.day}>
                    <Link
                      href={`/transactions?from=${d.day}&to=${d.day}`}
                      className="block rounded-xl border p-3 hover:bg-muted/50"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-medium">{formatISTDate(`${d.day}T12:00:00+05:30`)}</span>
                        <span className="font-semibold tabular-nums">{formatINR(d.total)}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        <span>
                          {d.count} {d.count === 1 ? "payment" : "payments"}
                        </span>
                        {d.categories.map((c) => (
                          <span key={c.name}>
                            {c.name} {formatINR(c.total)}
                          </span>
                        ))}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
