import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAuth } from "@/server/auth/auth";
import { createStoreAction } from "@/server/auth/actions";
import { getDb } from "@/server/db/client";
import { getStoreForOwner } from "@/server/services/stores";

async function NewStoreContent() {
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });

  if (!session?.user.id) {
    redirect("/sign-in");
  }

  const existing = await getStoreForOwner(getDb(), session.user.id);
  if (existing) {
    redirect("/app/products");
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <Link href="/" className="text-sm font-medium text-primary">
        StoreHand
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Create your store</h1>
      <p className="text-base text-secondary-text">
        This store starts empty. You can add products later.
      </p>
      <form action={createStoreAction} className="grid gap-4">
        <label className="grid gap-1 text-sm font-medium">
          Store name
          <Input name="name" required maxLength={80} defaultValue="My store" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Currency
          <Input name="currency" required maxLength={3} defaultValue="USD" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Timezone
          <Input
            name="timezone"
            required
            maxLength={80}
            defaultValue="America/New_York"
          />
        </label>
        <Button type="submit" className="h-11 min-h-11 px-4">
          Create store
        </Button>
      </form>
    </main>
  );
}

export default function NewStorePage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading store setup…" />}>
      <NewStoreContent />
    </Suspense>
  );
}
