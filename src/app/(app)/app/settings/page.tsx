import { Suspense } from "react";
import { headers } from "next/headers";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { SettingsForms } from "@/components/app/settings-forms";
import { getPublicAiKey } from "@/server/ai/keys";
import { getAuth } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { getCurrentStore } from "@/server/db/current-store";

async function SettingsContent() {
  const store = await getCurrentStore();
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });
  const aiKey = await getPublicAiKey(getDb(), store.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-base text-secondary-text">
          Store details, your AI key, CSV import and export, and account deletion.
        </p>
      </div>
      <SettingsForms
        store={{
          name: store.name,
          currency: store.currency,
          timezone: store.timezone,
          lowStockLimit: store.lowStockLimit,
        }}
        aiKey={aiKey}
        isDemo={store.isDemo}
        signedIn={Boolean(session?.user.id)}
      />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading settings…" />}>
      <SettingsContent />
    </Suspense>
  );
}
