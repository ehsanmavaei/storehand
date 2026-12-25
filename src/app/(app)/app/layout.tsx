import type { ReactNode } from "react";
import { Suspense } from "react";
import { AppNav } from "@/components/app/app-nav";
import { OfflineBanner } from "@/components/app/offline-banner";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { getDb } from "@/server/db/client";
import { getCurrentStore } from "@/server/db/current-store";

async function AppShell({ children }: { children: ReactNode }) {
  const store = await getCurrentStore(getDb());

  return (
    <div className="flex min-h-full flex-1">
      <AppNav storeName={store.name} />
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 md:hidden">
          <div>
            <p className="text-sm font-medium text-primary">StoreHand</p>
            <p className="text-base font-semibold">{store.name}</p>
          </div>
          <ThemeToggle />
        </header>
        <OfflineBanner />
        <div className="flex-1 px-4 py-5 md:px-8 md:py-8">{children}</div>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the sample store…" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
