import { redirect } from "next/navigation";
import { getActiveBusiness } from "@/lib/business";
import { Providers } from "@/components/providers";
import { AppNav } from "@/components/AppNav";
import { InstallPrompt } from "@/components/InstallPrompt";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const business = await getActiveBusiness();
  if (!business) redirect("/onboarding");

  return (
    <Providers business={business}>
      <AppNav />
      <InstallPrompt />
      <main className="w-full flex-1 px-4 pb-28 pt-4 md:ml-60 md:w-auto md:px-8 md:pb-10 md:pt-8">
        <div className="mx-auto max-w-4xl">{children}</div>
      </main>
    </Providers>
  );
}
