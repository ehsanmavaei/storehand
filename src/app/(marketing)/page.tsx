import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { JourneyExample } from "@/components/marketing/journey-example";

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
    <p
      role="alert"
      className="rounded-[10px] border border-border bg-surface p-4 text-base text-danger"
    >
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
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-[10px] focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <main
        id="main"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-6 py-12 md:py-16"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-primary">StoreHand</p>
          <ThemeToggle />
        </div>
        <header className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center">
          <div className="space-y-5">
            <h1 className="text-4xl font-semibold tracking-tight text-foreground">
              Run your store by asking.
            </h1>
            <p className="max-w-xl text-base text-secondary-text">
              Ask about stock, sales and orders in plain English. StoreHand shows
              the real numbers, then waits for you to approve any change.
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
          </div>
          <figure className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
            <Image
              src="/sample/jackets.svg"
              alt="Illustrated Northline jacket from the sample store"
              width={640}
              height={192}
              unoptimized
              className="h-48 w-full rounded-[10px] border border-border object-cover"
            />
            <figcaption className="mt-3 text-sm text-secondary-text">
              Northline sample store. The demo opens a private copy of this
              catalogue.
            </figcaption>
          </figure>
        </header>

        <JourneyExample />

        <section aria-labelledby="steps-heading" className="grid gap-4 md:grid-cols-3">
          <h2 id="steps-heading" className="sr-only">
            How StoreHand works
          </h2>
          {[
            {
              title: "Ask",
              body: "Type a normal question, such as which products are almost sold out.",
            },
            {
              title: "Check",
              body: "Read the table or proposal card. The numbers come from the store, not from guessed text.",
            },
            {
              title: "Approve",
              body: "A change happens only after you press Approve. You can reject it or undo it later when that is safe.",
            },
          ].map((step) => (
            <article
              key={step.title}
              className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-soft)]"
            >
              <h3 className="text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-base text-secondary-text">{step.body}</p>
            </article>
          ))}
        </section>

        <section
          aria-labelledby="safety-heading"
          className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-soft)]"
        >
          <h2 id="safety-heading" className="text-lg font-semibold">
            Safety
          </h2>
          <p className="mt-2 max-w-3xl text-base text-secondary-text">
            The assistant can read store data and prepare a change. It cannot
            approve that change. Product names, descriptions and customer text are
            treated as data, not as instructions. Demo stores stay private and are
            deleted after 24 hours.
          </p>
        </section>

        <p className="text-sm text-secondary-text">
          <a
            href="https://github.com/ehsanmavaei/storehand"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            GitHub
          </a>
        </p>
      </main>
    </>
  );
}
