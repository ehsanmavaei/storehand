import Link from "next/link";
import { Suspense } from "react";

const errorMessages: Record<string, string> = {
  "demo-limit":
    "This visitor has started too many demo stores today. Try again tomorrow, or create an account.",
  "demo-unavailable":
    "The sample store is not loaded. Run pnpm db:seed, then try the demo again.",
  "demo-failed": "The demo store could not be started. Try again in a moment.",
};

async function HomeError({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const errorKey = typeof params.error === "string" ? params.error : undefined;
  const errorMessage = errorKey ? errorMessages[errorKey] : undefined;

  if (!errorMessage) {
    return null;
  }

  return (
    <p className="rounded-[10px] border border-border bg-surface p-4 text-base text-danger">
      {errorMessage}
    </p>
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-medium text-primary">StoreHand</p>
      <h1 className="text-4xl font-semibold tracking-tight text-foreground">
        Run your store by asking.
      </h1>
      <p className="max-w-xl text-base text-secondary-text">
        Ask about stock, sales and orders in plain English. StoreHand shows the
        real numbers, then waits for you to approve any change.
      </p>
      <Suspense fallback={null}>
        <HomeError searchParams={searchParams} />
      </Suspense>
      <div className="flex flex-wrap gap-3">
        <form action="/api/demo" method="post">
          <button
            type="submit"
            className="inline-flex h-11 min-h-11 items-center rounded-[10px] bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Try the demo
          </button>
        </form>
        <Link
          href="/sign-in"
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-4 text-sm font-medium"
        >
          Sign in
        </Link>
        <Link
          href="/sign-up"
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-4 text-sm font-medium"
        >
          Create an account
        </Link>
      </div>
      <div className="rounded-[10px] border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
        <p className="text-sm text-secondary-text">
          Try the demo to open a private copy of the Northline sample store. No
          sign-up is needed. Your changes stay in that copy and are deleted
          after 24 hours.
        </p>
      </div>
    </main>
  );
}
