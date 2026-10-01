"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { pluralize } from "@/lib/label";

export type BusinessContextValue = {
  id: string;
  name: string;
  /** Singular word the business uses for a site, e.g. "Site" or "Project". */
  projectLabel: string;
  projectLabelPlural: string;
  role: "admin" | "member" | "worker";
  userId: string;
};

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function useBusiness(): BusinessContextValue {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error("useBusiness must be used inside <Providers>");
  return ctx;
}

type ProvidersProps = {
  business: Omit<BusinessContextValue, "projectLabelPlural">;
  children: React.ReactNode;
};

export function Providers({ business, children }: ProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
      }),
  );
  const { id, name, projectLabel, role, userId } = business;
  const value = useMemo<BusinessContextValue>(
    () => ({
      id,
      name,
      projectLabel,
      projectLabelPlural: pluralize(projectLabel),
      role,
      userId,
    }),
    [id, name, projectLabel, role, userId],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>
    </QueryClientProvider>
  );
}
