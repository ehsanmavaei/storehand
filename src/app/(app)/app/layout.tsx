import type { ReactNode } from "react";
import { Suspense } from "react";
import { headers } from "next/headers";
import { AppNav } from "@/components/app/app-nav";
import { OfflineBanner } from "@/components/app/offline-banner";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { signOutAction } from "@/server/auth/actions";
import { getAuth } from "@/server/auth/auth";
import { getCurrentStore } from "@/server/db/current-store";

async function AppShell({ children }: { children: ReactNode }) {
  const store = await getCurrentStore();
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });

  return (
    <div className="flex min-h-full flex-1">
      <AppNav
        storeName={store.name}
        isDemo={store.isDemo}
        signedIn={Boolean(session?.user.id)}
      />
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 md:hidden">
          <div>
            <p className="text-sm font-medium text-primary">StoreHand</p>
            <p className="text-base font-semibold">{store.name}</p>
            {store.isDemo ? (
              <p className="mt-1 text-sm text-secondary-text">
                Demo store, your changes are private and deleted after 24 hours
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {session?.user.id ? (
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="inline-flex h-11 min-h-11 items-center px-2 text-sm font-medium text-secondary-text"
                >
                  Sign out
                </button>
              </form>
            ) : null}
            <ThemeToggle />
          </div>
        </header>
        <OfflineBanner />
        <div className="flex-1 px-4 py-5 md:px-8 md:py-8">{children}</div>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the store…" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
